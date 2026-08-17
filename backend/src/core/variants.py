from copy import deepcopy
from typing import Dict, List, Optional, Union

from fastapi.responses import JSONResponse
from sqlmodel import select
from sqlmodel.orm.session import Session

from src.core.utils import (
    clean_up_replay_json,
    detect_language,
    has_editor_permissions,
    has_viewer_permissions,
    make_agnostic_llm_request,
    send_alert,
    update_db_model_with_request,
)
from src.db import with_db_session
from src.models.api_schema import (
    BadRequestResponse,
    InvalidPermissionsResponse,
    ListVariantReadResponse,
    NotFoundResponse,
    PaginationData,
    SuccessResponse,
    VariantCreateRequest,
    VariantReadResponse,
    VariantUpdateRequest,
)
from src.models.db_schema import Suite, Test, Variant
from src.models.enums import InteractionTypeEnum
from src.models.llm_evals import VariantGeneration
from src.settings import logger
from src.core.exceptions import BusinessLogicError
from src.utils import (
    get_language_variant_generation_prompt,
    get_variant_generation_prompt,
)


def get_original_variant(test: Test, db_session: Session) -> Optional[Variant]:
    # sort variants by created_at
    get_variants = db_session.exec(select(Variant).where(Variant.test_id == test.id).order_by(Variant.created_at)).all()

    if len(get_variants) == 0:
        send_alert(f"<!channel> No variants found for test {test.id}")
        logger.error(f"No variants found for test {test.id}")
        # delete the test
        db_session.delete(test)
        db_session.commit()
        return None

    return get_variants[0]


@with_db_session
def create_variant(
    request: VariantCreateRequest, actor: dict, db_session: Session
) -> Union[InvalidPermissionsResponse, NotFoundResponse, VariantReadResponse]:
    get_test = db_session.get(Test, request.test_id)

    if not get_test:
        return NotFoundResponse()

    if not has_editor_permissions(actor, get_test.suite.bot):
        return InvalidPermissionsResponse()

    # if the variant type is not passed, default to chat
    if not request.interaction_type:
        request.interaction_type = InteractionTypeEnum.CHAT

    # if replay_json is passed, simply add to database
    if request.replay_json:
        # clean up the passed in replay_json
        request.replay_json = clean_up_replay_json(request.replay_json)

        # detect language of the passed in replay_json
        language = detect_language(request.replay_json)

        new_variant = Variant.model_validate(
            request.model_dump()
            | {
                "language": language,
                "created_by": actor.get("id", "unknown"),
                "last_updated_by": actor.get("id", "unknown"),
            }
        )
        db_session.add(new_variant)
        db_session.commit()
        db_session.refresh(new_variant)
        db_session.refresh(get_test)

        # if is first variant of the full suite, then configure suite default language settings
        # note that we should skip if default_variant_language_settings is already set
        if (
            len(get_test.variants) == 1
            and len(get_test.suite.tests) == 1
            and not get_test.suite.default_variant_language_settings
        ):
            get_test.suite.default_variant_language_settings = [{"language": language, "count": 1}]
            get_test.suite.default_variant_count = 1
            db_session.commit()
            db_session.refresh(get_test.suite)

        # before returning, check if need to add more variants due to variant_count settings
        if len(get_test.variants) != get_test.variant_count:
            if get_test.use_default_variant_count:
                match_variants_to_suite(get_test, None, actor, db_session)
            else:
                simple_change_variant_count(get_test, None, actor, db_session)

        # update the test variant count to be accurate
        get_test.variant_count = len(get_test.variants)
        db_session.commit()

        return VariantReadResponse.model_validate(new_variant)

    # otherwise, generate a new variant from existing variants
    # get original variant
    original_variant = get_original_variant(get_test, db_session)

    if not original_variant:
        return NotFoundResponse(Variant)

    # if the language is the same as the original, remove from request
    # we dont reset the request.language so we can still set it on the new variant
    if original_variant.language == request.language:
        creation_language = None
    else:
        creation_language = request.language

    if not request.count:
        request.count = 1

    # generate additional variant(s)
    new_replay_jsons = generate_replay_jsons(
        original=original_variant.replay_json,
        count=request.count,
        existing_variants=get_test.variants,
        interaction_type=original_variant.interaction_type,
        language=creation_language,
        customization=request.customization,
    )

    for new_replay_json in new_replay_jsons:
        new_variant = Variant(
            test_id=get_test.id,
            replay_json=new_replay_json,
            interaction_type=original_variant.interaction_type,
            language=request.language,
            created_by=actor.get("id", "unknown"),
            last_updated_by=actor.get("id", "unknown"),
        )
        db_session.add(new_variant)
    db_session.commit()
    db_session.refresh(get_test)

    # update the test variant count to be accurate
    get_test.variant_count = len(get_test.variants)
    db_session.commit()

    return VariantReadResponse.model_validate(new_variant)


@with_db_session
def get_variant_by_id(
    variant_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, VariantReadResponse]:
    get_variant = db_session.get(Variant, variant_id)

    if not get_variant:
        return NotFoundResponse(Variant)

    if not has_viewer_permissions(actor, get_variant.test.suite.bot):
        return InvalidPermissionsResponse()

    return VariantReadResponse.model_validate(get_variant)


@with_db_session
def update_variant_by_id(
    request: VariantUpdateRequest, variant_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, VariantReadResponse]:
    get_variant = db_session.get(Variant, variant_id)

    if not get_variant:
        return NotFoundResponse(Variant)

    if not has_editor_permissions(actor, get_variant.test.suite.bot):
        return InvalidPermissionsResponse()

    original_replay_json_length = len(get_variant.replay_json["events"])

    get_variant = update_db_model_with_request(get_variant, request, db_session, actor)

    # If the length has changed, then we want to regenerate all other variants for this test
    if len(get_variant.replay_json["events"]) != original_replay_json_length:
        for variant in get_variant.test.variants:
            # skip the variant we are updating
            if variant.id == get_variant.id:
                continue
            regenerate_variant(get_variant, variant, db_session)

    return VariantReadResponse.model_validate(get_variant)


@with_db_session
def delete_variant_by_id(
    variant_id: str, actor: dict, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, BadRequestResponse, SuccessResponse]:
    get_variant = db_session.get(Variant, variant_id)

    if not get_variant:
        return NotFoundResponse(Variant)

    if not has_editor_permissions(actor, get_variant.test.suite.bot):
        return InvalidPermissionsResponse()

    get_test = get_variant.test

    # if is only variant, don't delete
    if len(get_variant.test.variants) == 1:
        return BadRequestResponse(message="Cannot delete the only variant in a test.")

    db_session.delete(get_variant)
    db_session.commit()

    # update the test variant count to be accurate
    get_test.variant_count = len(get_test.variants)
    db_session.commit()

    return SuccessResponse(message="Variant deleted successfully")


@with_db_session
def get_variants_by_test_id(
    test_id: str, actor: dict, limit: int, page: int, db_session: Session
) -> Union[NotFoundResponse, InvalidPermissionsResponse, ListVariantReadResponse]:
    get_test = db_session.get(Test, test_id)

    if not get_test:
        return NotFoundResponse(Test)

    if not has_viewer_permissions(actor, get_test.suite.bot):
        return InvalidPermissionsResponse()

    # TEMP: add language if not there
    for variant in get_test.variants:
        if not variant.language:
            variant.language = detect_language(variant.replay_json)
            db_session.commit()

    offset = (page - 1) * limit
    get_variants = db_session.exec(
        select(Variant)
        .where(Variant.test_id == test_id)
        .order_by(Variant.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()

    return ListVariantReadResponse(
        data=[VariantReadResponse.model_validate(variant) for variant in get_variants],
        pagination=PaginationData(items_len=len(get_test.variants), limit=limit, page=page),
    )


def match_variants_to_suite(
    get_test: Test, custom_instructions: Optional[str], actor: dict, db_session: Session
) -> None:
    """
    Match variants for a test to suite constraints. This may involve adding
    or removing variants depending on their language in order to satisfy the
    number of variants required by the Suite default settings.
    """
    # get original variant
    get_variant = get_original_variant(get_test, db_session)
    get_suite: Suite = get_test.suite

    if not get_variant:
        return

    # if no language on original variant, add it
    if not get_variant.language:
        get_variant.language = detect_language(get_variant.replay_json)
        db_session.commit()

    # if no interaction type on original variant, add it
    if not get_variant.interaction_type:
        get_variant.interaction_type = InteractionTypeEnum.CHAT
        db_session.commit()

    # Check if suite doesnt have language settings
    if not get_suite.default_variant_language_settings:
        # just add or remove variants to match count, keep same language
        simple_change_variant_count(get_test, custom_instructions, actor, db_session)
        return

    # For each language setting, ensure the number of variants with that language is correct
    language_to_count = {
        setting["language"]: setting["count"] for setting in get_suite.default_variant_language_settings
    }

    current_variant_languages = {}

    for variant in get_test.variants:
        # get language if doesnt exist
        if not variant.language:
            variant.language = detect_language(variant.replay_json)
            db_session.commit()

        # if no interaction type on variant, add it
        if not variant.interaction_type:
            variant.interaction_type = InteractionTypeEnum.CHAT
            db_session.commit()

        # check if we should add variant
        if variant.language in current_variant_languages:
            current_variant_languages[variant.language] += 1
        else:
            current_variant_languages[variant.language] = 1

    # clean exiting variants to ensure they match format of original
    clean_up_existing_variants(get_variant, get_test.variants, db_session)

    # go through language_to_count, add or remove variants as needed
    for language, count in language_to_count.items():
        # calculate how many we need to add/remove
        if language not in current_variant_languages:
            current_variant_languages[language] = 0

        delta = count - current_variant_languages[language]

        # if delta > 0, generate that many variants
        if delta > 0:
            new_replay_jsons = generate_replay_jsons(
                original=get_variant.replay_json,
                count=delta,
                existing_variants=get_test.variants,
                interaction_type=get_variant.interaction_type,
                language=language,
                customization=custom_instructions,
            )

            for new_replay_json in new_replay_jsons:
                new_variant = Variant(
                    created_by=actor.get("id", "unknown"),
                    last_updated_by=actor.get("id", "unknown"),
                    test_id=get_variant.test_id,
                    replay_json=new_replay_json,
                    language=language,
                    interaction_type=get_variant.interaction_type,
                )
                db_session.add(new_variant)

        # if delta < 0, remove that many variants
        elif delta < 0:
            extra_variants = db_session.exec(
                select(Variant)
                .where(Variant.test_id == get_variant.test_id)
                .where(Variant.language == language)
                .order_by(Variant.created_at.desc())
                .limit(min(abs(delta), len(get_test.variants) - 1))
            )
            for variant in extra_variants:
                db_session.delete(variant)

    # delete variants that arent a part of the language settings
    for variant in get_test.variants:
        # if language is not in language_to_count, remove the variant
        if variant.language not in language_to_count:
            db_session.delete(variant)

    db_session.commit()
    # Refresh test to get updated variant list after deletions
    db_session.refresh(get_test)

    # If the total number of variants doesn't match, then generate new (any language) variants
    if len(get_test.variants) != get_test.variant_count:
        simple_change_variant_count(get_test, custom_instructions, actor, db_session)

        db_session.commit()


def regenerate_variant(original_variant: Variant, bad_variant: Variant, db_session: Session) -> None:
    # regenerate the bad variant
    new_replay_json = generate_replay_jsons(
        original=original_variant.replay_json,
        count=1,
        existing_variants=[],
        interaction_type=bad_variant.interaction_type,
        language=bad_variant.language,
    )
    bad_variant.replay_json = new_replay_json[0]
    db_session.commit()
    db_session.refresh(bad_variant)


def clean_up_existing_variants(
    original_variant: Variant, existing_variants: List[Variant], db_session: Session
) -> None:
    # go through existing variants
    for variant in existing_variants:
        # ensure same length as original
        if len(variant.replay_json["events"]) != len(original_variant.replay_json["events"]):
            regenerate_variant(original_variant, variant, db_session)
            continue

        # ensure each event matches the same type as original
        for i, event in enumerate(original_variant.replay_json["events"]):
            if event["type"] != variant.replay_json["events"][i]["type"]:
                regenerate_variant(original_variant, variant, db_session)
                break


def simple_change_variant_count(get_test: Test, customization: Optional[str], actor: dict, db_session: Session) -> None:
    """
    Either add new variants (by simply copying the original) or remove extra variants.
    Calling this function implicitly means that the test.variants != test.variant_count
    """
    # get original variant
    get_variant = get_original_variant(get_test, db_session)

    if not get_variant:
        return

    # TEMP: if no language on original variant, add it
    if not get_variant.language:
        get_variant.language = detect_language(get_variant.replay_json)

    # Check amount of variants to generate (can be negative)
    need_to_generate = get_test.variant_count - len(get_test.variants)

    # clean exiting variants to ensure they match format of original
    clean_up_existing_variants(get_variant, get_test.variants, db_session)
    db_session.refresh(get_test)

    # generate new variants
    if need_to_generate > 0:
        new_replay_jsons = generate_replay_jsons(
            original=get_variant.replay_json,
            count=need_to_generate,
            existing_variants=get_test.variants,
            interaction_type=get_variant.interaction_type,
            language=get_variant.language,
            customization=customization,
        )

        for i in range(need_to_generate):
            new_variant = Variant(
                test_id=get_variant.test_id,
                replay_json=new_replay_jsons[i],
                language=get_variant.language,
                interaction_type=get_variant.interaction_type,
                created_by=actor.get("id", "unknown"),
                last_updated_by=actor.get("id", "unknown"),
            )
            db_session.add(new_variant)

    # delete extra variants
    elif need_to_generate < 0:
        extra_variants = db_session.exec(
            select(Variant)
            .where(Variant.test_id == get_variant.test_id)
            .order_by(Variant.created_at.desc())
            .limit(min(abs(need_to_generate), len(get_test.variants) - 1))
        )
        for variant in extra_variants:
            db_session.delete(variant)

    db_session.commit()


def generate_replay_jsons(
    original: dict,
    count: int,
    existing_variants: List[Variant],
    interaction_type: InteractionTypeEnum,
    language: Optional[str] = None,
    customization: Optional[str] = None,
) -> List[dict]:
    # start with exact copies of original
    new_replay_jsons = [deepcopy(original) for _ in range(count)]

    # go through original, find events that need variants
    for i, event in enumerate(original.get("events", [])):
        # skip all non typing events for chat
        if interaction_type == InteractionTypeEnum.CHAT and event["type"] != "keyup":
            continue

        # skip all typing events with no content
        if not event["content"]:
            continue

        # grab the prompt
        original_prompt = event["content"]
        # grab the existing variant prompts
        existing_variant_prompts = []
        for variant in existing_variants:
            if variant.replay_json["events"][i].get("content"):
                existing_variant_prompts.append(variant.replay_json["events"][i]["content"])

        # specifically for a single language translation, make sure it is direct mapping translation
        if language and count == 1:
            messages = [
                {
                    "role": "system",
                    "content": get_language_variant_generation_prompt(),
                },
                {
                    "role": "user",
                    "content": (
                        f"You must make a single variant in {language} of the following content:\n\n{original_prompt}"
                    ),
                },
            ]
            response: VariantGeneration = make_agnostic_llm_request(messages, VariantGeneration)

        else:
            # get alternative prompts
            messages = [
                {
                    "role": "system",
                    "content": get_variant_generation_prompt(language, customization),
                },
                {
                    "role": "user",
                    "content": (
                        f"Existing variants: {existing_variant_prompts}\n\nYou MUST create exactly {count} NEW"
                        f" variant(s). The text content to create {count} new variants of is:\n\n`{original_prompt}`"
                    ),
                },
            ]
            response: VariantGeneration = make_agnostic_llm_request(messages, VariantGeneration)

        # remove any special escape characters
        escapes = ["\n", "\t", "\r"]
        for variant in response.variants:
            for escape in escapes:
                variant = variant.replace(escape, "")

        if len(response.variants) != count:
            raise BusinessLogicError(f"Expected {count} variants, but got {len(response.variants)}")

        # update the new replay jsons
        for j, variant in enumerate(response.variants):
            new_replay_jsons[j]["events"][i]["content"] = variant

    return new_replay_jsons
