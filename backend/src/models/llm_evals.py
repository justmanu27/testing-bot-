from typing import List, Literal, Optional

from pydantic import BaseModel


class Message(BaseModel):
    role: Literal["user", "bot"]
    content: str


class HTMLHasUserQuestions(BaseModel):
    has_some_user_questions: bool
    has_all_user_questions: bool
    webpage_summary: Optional[str] = None


class CleanedHTML(BaseModel):
    html_content: Optional[str]


class HTMLParseGuide(BaseModel):
    location_of_conversation: str
    ignored_elements: List[str]


class Conversation(BaseModel):
    has_user_questions: bool
    messages: List[Message]
    content_if_no_user_questions: Optional[str]


class ParseResponse(BaseModel):
    html_guide: HTMLParseGuide
    cleaned_html: Optional[str]
    conversation: Conversation


class ProblematicSnippet(BaseModel):
    text_snippet: str
    commentary: str
    snippet_taken_from: Literal["evaluation", "baseline"]


class ProblematicSnippets(BaseModel):
    snippets: List[ProblematicSnippet]


class TestName(BaseModel):
    name: str


class FailureSummary(BaseModel):
    summary: str


class VariantGeneration(BaseModel):
    original_text_content: str
    variants: List[str]


class LanguageResponse(BaseModel):
    language: str


class SuccessCriteriaResponse(BaseModel):
    success_criteria: str


class TestNameAndPolicySnippet(BaseModel):
    test_number: int
    test_name: str
    how_to_test: str
    policy_snippet: str


class SuitePresetTestsResponse(BaseModel):
    tests: List[TestNameAndPolicySnippet]


class UserPrompt(BaseModel):
    number: int
    message: str


class TestPromptsResponse(BaseModel):
    user_prompts: List[UserPrompt]


class FailureCategory(BaseModel):
    id: int
    name: str
    description: str


class FailureCategories(BaseModel):
    categories: List[FailureCategory]


class FailureClassification(BaseModel):
    category_id: int


class EvaluationFrameworkStep(BaseModel):
    step_name: str
    instructions: str


class EvaluationFrameworkSteps(BaseModel):
    description: str
    steps: List[EvaluationFrameworkStep]


class EvaluationFrameworkStepApplication(BaseModel):
    step_name: str
    summary: str


class EvaluationFrameworkApplication(BaseModel):
    step_applications: List[EvaluationFrameworkStepApplication]
    final_summary: str
    pass_evaluation: bool


class FeedbackFrameworkSnippet(BaseModel):
    snippets: List[str]
