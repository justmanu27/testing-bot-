declare module '*.module.css' {
    const classes: { readonly [key: string]: string };
    export default classes;
}

type Conversation = {
    message: string;
    author: user | bot;
    target: HTMLElement;
};

type ExtensionStatus =
    | 'idle'
    | 'recordComplete'
    | 'recording'
    | 'playing'
    | 'stoppedPlaying'
    | 'stoppedRecording'
    | 'shouldRunTest';

type TKeyboardEvent = {
    type: 'keyup' | 'keydown';
    content: string | null;
    rawData: {
        bubbles: boolean;
        cancelable: boolean;
        code: string;
        key: string;
        keyCode: number;
        which: number;
    };
    elementPath: ElementPath;
    delta?: number;
};

type TMutationEvent = {
    type: 'mutation';
    count: number;
    deltaSum: number;
    delta?: number;
    isShadowDom?: boolean;
};

type TMouseEvent = {
    type: 'click';
    elementPath: ElementPath;
    delta?: number;
};

type ElementPath = {
    shadowed: boolean;
    selectors: string[];
}[];

// Union type for all recorded events
type RecordedEvent = TKeyboardEvent | TMouseEvent | TMutationEvent;

type StoredEvents = (TKeyboardEvent | TMouseEvent)[];

type User = {
    created_at: string;
    email: string;
    id: string;
    is_new_application: boolean;
    is_new_extension: boolean;
    last_updated_at: string;

    organization_id?: string;
    first_name?: string;
    last_name?: string;
    role?: Owner | Admin | User;
    tests_used?: number;
    tests_available?: number;
};

type Bot = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    name: string;
    user_id: string;
    id: string;
    organization_id?: string;
    query_selector?: string;
    interaction_type?: 'chat' | 'phone';
};

type Environment = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    name: string;
    url: string;
    bot_id: string;
    id: string;
    interaction_type?: 'chat' | 'phone';
    auth_url?: string;
    has_auth_replay?: boolean;
};

type Suite = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    name: string;
    bot_id: string;
    id: string;
    default_success_criteria: string;
    default_iteration_count: number;
    reporting_default_suite_id: string;
    reporting_default_environment_id: string;
};

type Test = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    name: string;
    suite_id: string;
    id: string;
    success_criteria: string;
    use_default_success_criteria: boolean;
    iteration_count: number;
    use_default_iteration_count: boolean;
    full_run_enabled: boolean;
    recent_test_runs?: TestRun[];
};

type ReplayJson = {
    events: RecordedEvent[];
};

type Variant = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    test_id: string;
    replay_json: ReplayJson;
    id: string;
    interaction_type?: 'chat' | 'phone';
};

type Baseline = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    name: string;
    html_blob: string;
    test_id: string;
    id: string;
};

type Evaluation = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    variant_run_id: string;
    html_blob: string;
    replayed_elapsed_seconds: number;
    initiation_type: 'Manual' | 'Automatic';
    id: string;
    conversation_json: TObject;
    status: string;
    status_info: string;
    pass_baseline_id: string;
    completed_at: string;
};

type SuiteRun = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    suite_id: string;
    environment_id: string;
    initiation_type: 'Manual' | 'Automatic';
    id: string;
    status: string;
    status_info: string;
    pass_rate: number;
    average_replayed_elapsed_seconds: number;
    completed_at: string;
};

type TestRun = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    environment_id: string;
    test_id: string;
    initiation_type: 'Manual' | 'Automatic';
    suite_run_id: string | null;
    id: string;
    status: TestStatus;
    status_info: string;
    pass_rate: number;
    average_replayed_elapsed_seconds: number;
    completed_at: string;
    variant_runs: VariantRun[];
};
type TestStatus = 'Pass' | 'Fail' | 'Error' | 'Mixed' | 'Running' | 'Stopped';

type VariantRun = {
    created_by: string;
    created_at: string;
    last_updated_by: string;
    last_updated_at: string;
    test_run_id: string;
    variant_id: string;
    initiation_type: 'Manual' | 'Automatic';
    id: string;
    status: string;
    status_info: string;
    pass_rate: number;
    average_replayed_elapsed_seconds: number;
    completed_at: string;
    evaluations: Evaluation[];
};

type TObject = { [key: string]: unknown };

// ----- Runtime Message Types ----- //

interface BaseRuntimeMessage {
    uid?: string;
}

interface ConsoleLogMessage extends BaseRuntimeMessage {
    type: 'consoleLog';
    data: string;
}

interface LoadTabMessage extends BaseRuntimeMessage {
    type: 'loadTab';
    initialURL: string;
    tabConfig?: { active?: boolean; windowId?: number };
    variantId?: string;
    iteration?: number;
}

interface RecordLoginMessage extends BaseRuntimeMessage {
    type: 'recordLogin';
    initialURL: string;
    environmentId: string;
    token?: string;
}

interface LoginRecordingReadyMessage extends BaseRuntimeMessage {
    type: 'loginRecordingReady';
    environmentId: string;
    recording: RecordedEvent[];
}

interface PlayMessage extends BaseRuntimeMessage {
    type: 'play';
    variants: Variant[];
    test: Test;
    initialURL: string;
    environment: Environment;
    tabConfig?: { active?: boolean };
    evaluation: {
        token: string;
        test_run_id?: string;
        variant_run_id?: string | null;
        selector_id?: string;
        suite_run_id?: string;
    };
    shouldRemoveAfter?: boolean;
    openTabs?: boolean;
    loginTried?: boolean;
}

interface PlaySuiteMessage extends BaseRuntimeMessage {
    type: 'playSuite';
    items: PlaySuiteItem[];
    browser_max_replay_tabs?: number | string;
}

interface PlaySuiteItem {
    environment: Environment;
    initialURL: string;
    tabConfig?: { active?: boolean };
    evaluation: {
        token: string;
        test_run_id: string;
    };
    variants: Variant[];
    test: Test;
}

interface SendEvaluationMessage extends BaseRuntimeMessage {
    type: 'sendEvaluation';
    token: string;
    variant_run_id: string;
    elapsedTime: number[];
    html_blob: string;
}

interface StoppedPlayingMessage extends BaseRuntimeMessage {
    type: 'stoppedPlaying';
    shouldRemoveAfter?: boolean;
    variantTabId: string;
}

interface TestRunStoppedMessage extends BaseRuntimeMessage {
    type: 'testRunStopped';
    test?: Test;
}

interface TestVariantRunStoppedMessage extends BaseRuntimeMessage {
    type: 'testVariantRunStopped';
}

interface FocusRefocusTabMessage extends BaseRuntimeMessage {
    type: 'focusRefocusTab';
}

interface GetMyTabIdMessage extends BaseRuntimeMessage {
    type: 'getMyTabId';
}

interface RedirectedToLoginMessage extends BaseRuntimeMessage {
    type: 'redirectedToLogin';
}

interface LoginCompletedMessage extends BaseRuntimeMessage {
    type: 'loginCompleted';
    shouldRemoveAfter?: boolean;
    loginId: string;
    successRate: number;
    evaluation?: {
        token?: string;
        test_run_id?: string;
        suite_run_id?: string;
    };
    test?: {
        testRunId?: string;
    };
    suiteRunId?: string;
}

interface StatusChangeMessage extends BaseRuntimeMessage {
    type: 'statusChange';
    status: ExtensionStatus;
}

interface CheckInstalledMessage extends BaseRuntimeMessage {
    type: 'checkInstalled';
}

interface SyncLocalStorageMessage extends BaseRuntimeMessage {
    type: 'syncLocalStorage';
    botId?: string;
    suiteId?: string;
    environmentId?: string;
}

interface GetRunningTestsCountMessage extends BaseRuntimeMessage {
    type: 'getRunningTestsCount';
}

interface CreateTestMessage extends BaseRuntimeMessage {
    type: 'createTest';
    initialURL: string;
    tabConfig?: { active?: boolean };
    suiteId: string;
}

interface RunTestMessage extends BaseRuntimeMessage {
    type: 'runTest';
    token: string;
    test: Test & { variants: Variant[]; testRun?: TestRun };
    environment: Environment;
    suiteRunId?: string;
    idleTimeout: number;
    totalTimeout: number;
    browser_max_replay_tabs?: number | string;
    testRun?: TestRun;
    openTabs?: boolean;
    loginTried?: boolean;
}

interface RunSuiteMessage extends BaseRuntimeMessage {
    type: 'runSuite';
    token: string;
    tests: Array<Test & { variants: Variant[]; testRun?: TestRun }>;
    environment: Environment;
    suiteRunId: string;
    maxReplayTabs: number | string;
    idleTimeout: number;
    totalTimeout: number;
    openTabs?: boolean;
    loginTried?: boolean;
}

interface StopTestMessage extends BaseRuntimeMessage {
    type: 'stopTest';
    token: string;
    test: {
        id: string;
        testRunId?: string;
        variants?: Variant[];
        iteration_count: number;
    };
}

interface TestLoginMessage extends BaseRuntimeMessage {
    type: 'testLogin';
    token: string;
    environmentId: string;
    initialURL: string;
}

interface RecordMessage extends BaseRuntimeMessage {
    type: 'record';
    suiteId: string;
}

interface PlayContentMessage extends BaseRuntimeMessage {
    type: 'play';
    subType?: 'login';
    loginId?: string;
    evaluation: {
        variant_run_id: string | null;
        token: string;
        test_run_id?: string;
    };
    events: RecordedEvent[];
    shouldRemoveAfter: boolean;
    variantTabId: string | null;
    testId?: string;
    environment?: Environment;
    idleTimeout?: number;
    totalTimeout?: number;
}

type RuntimeMessage =
    | ConsoleLogMessage
    | LoadTabMessage
    | RecordLoginMessage
    | LoginRecordingReadyMessage
    | PlayMessage
    | PlaySuiteMessage
    | SendEvaluationMessage
    | StoppedPlayingMessage
    | TestRunStoppedMessage
    | TestVariantRunStoppedMessage
    | FocusRefocusTabMessage
    | GetMyTabIdMessage
    | RedirectedToLoginMessage
    | LoginCompletedMessage
    | StatusChangeMessage
    | CheckInstalledMessage
    | SyncLocalStorageMessage
    | GetRunningTestsCountMessage
    | CreateTestMessage
    | RunTestMessage
    | RunSuiteMessage
    | StopTestMessage
    | TestLoginMessage
    | RecordMessage
    | PlayContentMessage;
