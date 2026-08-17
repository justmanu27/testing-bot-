import { clsx, ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const isDev = process.env.NODE_ENV === "development";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const getVariantLetter = (index: number) => {
  const numLetters = Math.floor(index / 26) + 1;
  const letter = String.fromCharCode("A".charCodeAt(0) + (index % 26));
  return letter.repeat(numLetters);
};

export const cronRadioOptions = {
  not_scheduled: "No Schedule",
  daily: "Every Day",
  weekly: "Every Week",
  monthly: "Every Month",
};

export const convertCronToVariables = (cronExpression: string, timezone: string | null) => {
  if (!cronExpression) return null;

  const [minute, hour, dayOfMonth, , daysOfWeek] = cronExpression.replace("cron(", "").replace(")", "").split(" ");

  let newSelectedOption: string;
  let newSelectedDaysOfWeek: string[] = [];
  let newSelectedHour: string = hour;
  let newSelectedMinute: string = minute;
  let newSelectedAmPm: string = "AM";
  let newSelectedDayOfMonth: string = "1";

  // Determine schedule type
  if (daysOfWeek === "*" || dayOfMonth === "*") {
    newSelectedOption = cronRadioOptions.daily;
  } else if (daysOfWeek !== "?") {
    newSelectedOption = cronRadioOptions.weekly;
    newSelectedDaysOfWeek = daysOfWeek.split(",").map((day) => day.charAt(0) + day.substring(1).toLowerCase());
  } else if (dayOfMonth !== "*" && dayOfMonth !== "?") {
    newSelectedOption = cronRadioOptions.monthly;
    newSelectedDayOfMonth = dayOfMonth;
  } else {
    newSelectedOption = cronRadioOptions.not_scheduled;
  }

  // Convert hour to 12-hour format
  let hourNum = parseInt(newSelectedHour);
  if (hourNum >= 12) {
    newSelectedAmPm = "PM";
    if (hourNum > 12) {
      newSelectedHour = (hourNum - 12).toString();
    }
  } else if (hourNum === 0) {
    newSelectedHour = "12";
  }

  // Pad minute with leading zero if necessary
  newSelectedMinute = newSelectedMinute.padStart(2, "0");

  // return state
  return {
    newSelectedOption,
    newSelectedDaysOfWeek,
    newSelectedHour,
    newSelectedMinute,
    newSelectedAmPm,
    newSelectedDayOfMonth,
    timezone,
  };
};

export const cronScheduleToReadable = (cronSchedule: string, timezone: string) => {
  if (!cronSchedule) return "Not Scheduled";

  const splitParts = convertCronToVariables(cronSchedule, timezone);

  // if daily
  if (splitParts?.newSelectedOption === cronRadioOptions.daily) {
    return `every day at ${splitParts.newSelectedHour}:${splitParts.newSelectedMinute} ${splitParts.newSelectedAmPm}`;
  }

  // if weekly
  if (splitParts?.newSelectedOption === cronRadioOptions.weekly) {
    return `every ${splitParts.newSelectedDaysOfWeek.join(", ")} at ${splitParts.newSelectedHour}:${
      splitParts.newSelectedMinute
    } ${splitParts.newSelectedAmPm}`;
  }

  // if monthly
  if (splitParts?.newSelectedOption === cronRadioOptions.monthly) {
    return `on day ${splitParts.newSelectedDayOfMonth} of each month at ${splitParts.newSelectedHour}:${splitParts.newSelectedMinute} ${splitParts.newSelectedAmPm}`;
  }
  // fallback
  return cronSchedule;
};

export const filterOptions = [
  {
    key: 1,
    label: "View all",
    status: "View all",
    include: false,
  },
  {
    key: 2,
    label: "Failed",
    status: "Fail",
    include: true,
  },
  {
    key: 3,
    label: "Passed",
    status: "Pass",
    include: true,
  },
  {
    key: 4,
    label: "Mixed",
    status: "Mixed",
    include: true,
  },
  {
    key: 5,
    label: "Running",
    status: "Running",
    include: true,
  },
  {
    key: 6,
    label: "Stopped",
    status: "Stopped",
    include: true,
  },
  {
    key: 7,
    label: "Skipped",
    status: "Skipped",
    include: true,
  },
  {
    key: 1,
    label: "Error",
    status: "Error",
    include: true,
  },
];

export const getStatuses = filterOptions?.filter((status) => status?.include)?.map((status) => status?.status);

export const TabBtn = ["Suite’s default", "Custom"];

export const configOption = {
  most_recent_same_environment: "most_recent_same_environment",
  most_recent_different_environment: "most_recent_different_environment",
  specific_suite_run: "specific_suite_run",
};

export const homeNavData = [
  {
    label: "Product",
    sub: [
      {
        label: "How it works",
        link: "/product/how-it-works",
      },
      {
        label: "Architecture",
        link: "/product/architecture",
      },
      {
        label: "Key Concepts",
        link: "/product/concepts",
      },
      {
        label: "Deployment Options",
        link: "/product/deployment",
      },
    ],
  },
  {
    label: "Solutions",
    sub: [
      {
        label: "Regression Testing",
        link: "/solutions/regression",
      },
      {
        label: "Performance Testing",
        link: "/solutions/performance",
      },
      {
        label: "AI-Powered Coverage",
        link: "/solutions/coverage",
      },
      {
        label: "Adversarial Testing",
        link: "/solutions/adversarial",
      },
      {
        label: "Multi-Language Testing",
        link: "/solutions/multi-language",
      },
    ],
  },
  {
    label: "Pricing",
    link: "/pricing",
  },
  {
    label: "Resources",
    sub: [
      {
        label: "Demos",
        link: "https://youtube.com/@bottest-ai",
        target: "_blank",
      },
      {
        label: "FAQ",
        link: "/resources/faq",
      },
      {
        label: "Documentation",
        link: "https://docs.bottest.ai/",
        target: "_blank",
      },
    ],
  },
  {
    label: "Company",
    sub: [
      {
        label: "About us",
        link: "/company/about",
      },
      {
        label: "Contact us",
        link: "/company/contact",
      },
      {
        label: "Blog",
        link: "/blog",
      },
      {
        label: "Careers",
        link: "https://www.linkedin.com/company/bottest-ai/jobs/",
        target: "_blank",
      },
    ],
  },
];

export const homeFooterNavData = [
  {
    title: "Product",
    links: [
      {
        label: "How it works",
        href: "/product/how-it-works",
      },
      {
        label: "Architecture",
        href: "/product/architecture",
      },
      {
        label: "Key Concepts",
        href: "/product/concepts",
      },
      {
        label: "Deployment Options",
        href: "/product/deployment",
      },
    ],
  },
  {
    title: "SOLUTIONS",
    links: [
      {
        label: "Regression Testing",
        href: "/solutions/regression",
      },
      {
        label: "Performance Testing",
        href: "/solutions/performance",
      },
      {
        label: "AI-Powered Coverage",
        href: "/solutions/coverage",
      },
      {
        label: "Adversarial Testing",
        href: "/solutions/adversarial",
      },
      {
        label: "Multi-Language Testing",
        href: "/solutions/multi-language",
      },
    ],
  },
  {
    title: "pricing",
    links: [
      {
        label: "Comparison",
        href: "/pricing",
      },
    ],
  },
  {
    title: "resources",
    links: [
      {
        label: "Demos",
        href: "https://youtube.com/@bottest-ai",
        target: "_blank",
      },
      {
        label: "FAQ",
        href: "/resources/faq",
      },
      {
        label: "Documentation",
        href: "https://docs.bottest.ai/",
        target: "_blank",
      },
    ],
  },
  {
    title: "company",
    links: [
      {
        label: "About us",
        href: "/company/about",
      },
      {
        label: "Contact us",
        href: "/company/contact",
      },
      {
        label: "Careers",
        href: "https://www.linkedin.com/company/bottest-ai/jobs/",
        target: "_blank",
      },
      {
        label: "Blog",
        href: "/blog",
      },
    ],
  },
];

export const homeStepsData = [
  {
    title: "1. Record",
    description: "With just a few clicks, record Tests and set up Baselines for your conversation.",
    img: "/assets/home/record.svg",
  },
  {
    title: "2. Evaluate",
    description: "When testing, responses are evaluated against the established Baseline.",
    img: "/assets/home/evaluate.svg",
  },
  {
    title: "3. Improve",
    description: "Analytics highlight key areas for improvement in your chatbot.",
    img: "/assets/home/improve.svg",
  },
];

export const architectureHeroData = [
  {
    title: "Chrome Extension",
    description:
      "Record new Tests and run them straight from your browser. Smart recording technology tracks complex UI interactions.",
    link: "#chrome-extension",
  },
  {
    title: "Test Repository",
    description:
      "Manage your full Suite of Tests, Baselines, and Test Run results all in one central place. Share and collaborate across your team.",
    link: "#test-repository",
  },
  {
    title: "Analytics Platform",
    description:
      "Track Test Run data to understand performance over time. Receive emailed reports highlighting changes key metrics.",
    link: "#analytics-platform",
  },
  {
    title: "Test Evaluator",
    description: "Have confidence in your chatbot’s performance with the bottest.ai LLM-powered evaluation engine.",
    link: "#test-evaluator",
  },
  {
    title: "bottest.ai Database",
    description: "Store all your testing data with built-in security, privacy, reliability, and SOC2 compliance.",
    link: "#bottestai-database",
  },
  {
    title: "Execution Engine",
    description:
      "Run Tests in the cloud on an automated schedule or hook into existing CI/CD pipelines with secure APIs.",
    link: "#execution-engine",
  },
];

export const pricingData = [
  {
    title: "Starter",
    description: "For getting started and small scale testing.",
    benefits: ["1 User", "1 Bot", "1 Suite", "1 Environment", "10 Tests", "100 Evaluations"],
    price: 0,
    button: "Start for free",
  },
  {
    title: "Individual",
    description: "For solo testers, simple projects, or those on a budget.",
    benefits: ["1 User", "2 Bots", "10 Suites", "6 Environments", "100 Tests", "1,000/mo Evaluations"],
    price: 25,
    button: "Get Individual",
  },
  {
    title: "Professional",
    description: "For teams and businesses who want full Test coverage.",
    benefits: [
      "5 User",
      "10 Bot",
      "Unlimited Suites",
      "Unlimited Environments",
      "Unlimited Tests",
      "10,000/mo Evaluations",
    ],
    price: 250,
    button: "Get Professional",
  },
  {
    title: "Enterprise",
    description: "For those needing an enterprise-grade solution, with custom pricing.",
    benefits: [
      "Unlimited Users",
      "Unlimited Bots",
      "Unlimited Suites",
      "Unlimited Environments",
      "Unlimited Tests",
      "Unlimited Evaluations",
    ],
    price: "Let's talk",
    button: "Contact us",
  },
];

export const pricingTable = [
  ["Performance Testing", true, true, true, true],
  ["Trending Analytics", true, true, true, true],
  ["Multi-Language Testing", false, true, true, true],
  ["Cloud Suite Runs", false, false, true, true],
  ["Scheduled Suite Runs", false, false, true, true],
  ["Adversarial Testing", false, false, true, true],
  ["Suite Run Reports", false, false, true, true],
  ["Test Coverage Generation", false, false, true, true],
];

export const faqContent = [
  {
    index: "what_chatbot_testing_is",
    question: "What is chatbot testing?",
    answer:
      "Chatbot testing validates that an AI chatbot produces an expected output to a series of test prompts. The testing effort ensures that the chatbot delivers the promised user experience in a performant and secure manner. Generally, this is very difficult to do without automation, or can be extremely time consuming. For example, you might want to test that a customer-facing healthcare chatbot can accurately answer questions about how to alleviate symptoms from the common cold, but also will stay inline with its responsibilities and won’t try to diagnose your users with diseases. Testing is performed to:",
    bullets: [
      "Ensure that a chatbot generates relevant information that is correct and useful to the user.",
      "Verify that the chatbot’s performance is acceptable when a bot is initially released.",
      "Validate that a new chatbot release is not providing sub-standard response times compared to performance baselines established in prior releases.",
      "Certify that the chatbot is secure and that the necessary guardrails are in place to prevent responses that contain harmful or confidential information.",
    ],
  },
  {
    index: "how_to_test_a_chatbot",
    question: "How do I test a chatbot?",
    answer:
      "For effective chatbot testing, it is important to evaluate the chatbot using well-designed test cases and a repeatable process. In order to achieve this goal:",
    bullets: [
      "Test cases must be thoughtfully defined and organized into test suite",
      "A testing baseline must be established for both expected functionality and chatbot performance. The bot response for each round of testing is evaluated against this established baseline.",
      "The full suite of test cases must be executed after every change made to the chatbot to ensure that there is no negative impact on user experience.",
      "A separate chatbot test environment must be created and maintained so that full regression test cycles can be applied to the chatbot after a change without impacting end users.",
    ],
  },
  {
    index: "best_practices_for_chatbot_testing",
    question: "What are the best practices for chatbot testing?",
    answer: "A system that successfully tests AI chatbots must:",
    bullets: [
      "Ensure that a chatbot generates relevant information that is correct and useful to the user. This represents the functional testing component of chatbot validation. A test case is built for this type of testing for each expected class of user input.",
      "Verify that the chatbot’s performance is acceptable when a bot is initially released.",
      "Validate that a new chatbot release is not providing sub-standard response times compared to performance baselines established in prior releases.",
      "Perform security testing to verify that the chatbot is secure and that the necessary guardrails are in place to prevent responses that contain harmful or confidential information.",
    ],
  },
  {
    index: "how_chatbot_test_cases_should_be_defined",
    question: "How should chatbot test cases be defined?",
    answer:
      "AI chatbot test cases require a different approach from traditional UI testing because the LLMs that are used to power these types of bots typically do not provide identical responses to a prompt within a chatbot conversation. In order to build effective chatbot test cases:",
    bullets: [
      "A large Language Model should be used to evaluate chatbot conversations to determine if responses to user questions are effectively equivalent to the baseline, even when there are small variances in the response.",
      "The testing system must allow for multiple baselines to be established to handle scenarios where there are multiple valid answers to a question.",
      "The system must provide a mechanism for a human reviewer to provide feedback to the error management system. For example, a user may want to flag a response that was initially evaluated to be an error and convert it into a valid test baseline.",
      "Each test case must support multiple variants since there are often many ways to form the same question using language. For example, a customer support system should provide essentially the same answers to the the questions “How do I use product X” and “I don’t understand how product X should be used”.",
    ],
  },
  {
    index: "why_automation_is_essential_to_testing_chatbots",
    question: "Why is automation essential to software testing for chatbots?",
    answer:
      "Optimization and security verification for any production-grade AI chatbot solution is essential. Streamlining this effort for a complex enterprise deployment without automation is impossible.",
    bullets: [
      "Every small change in the chatbot prompting instructions requires a full regression test of all chatbot functionality and a re-validation of security guardrails. This continuous testing effort cannot be supported at scale with only manual testers.",
      "Conversational AI chatbots in the enterprise are typically only one component of an automation solution. For example, a virtual assistant deployed in an enterprise may rely on models based on in-house training data and leverage APIs to an internal e-commerce system or other machine learning models. When any changes occur to connected systems, a complete end-to-end regression is required to validate that the chatbot satisfies all critical use cases. This type of extensive testing is only possible through automation.",
      "The requirement for supporting multiple baselines to evaluate the variable nature of chatbot responses correctly is difficult to handle without automation, as each tester must be familiarized with a broad spectrum of responses that are considered valid.",
      "Testing for security guardrail enforcement involves carefully crafted test cases based on knowledge of the vulnerabilities of state-of-the-art language models. These skills are beyond the scope of the testing services provided in most organizations.",
    ],
  },
  {
    index: "how_traditional_automation_tools_fall_short_when_testing_chatbots",
    question: "How do traditional automation testing tools fall short when testing AI chatbots?",
    answer:
      "Traditional automation testing tools or automation providers leverage a set oftechniques and technologies that fall short of the requirements for the testingof chatbots. These shortcomings include:",
    bullets: [
      "Selenium or similar technologies record and replay tests for automated test execution. While this approach works well for testing traditional user interfaces, it falls short when facing the varied formats of chatbot responses in a conversational flow.",
      "Each test scenario is defined based on input steps and a specific expected output. Since LLM-based chatbots produce variability in their responses, testing chatbots requires a valid semantic comparison of results against multiple acceptable benchmarks.",
      "Chatbot development necessitates a highly iterative process where LLM prompts are continuously modified until an optimal overall solution is achieved. Traditional testing automation tools are capable of supporting the extensive a/b testing that is required to streamline this effort.",
    ],
  },
  {
    index: "difference_between_chatbot_testing_and_traditional_testing",
    question:
      "How is chatbot testing different from traditional application testing or traditional automation testing?",
    answer:
      "AI chatbots, powered by ChatGPT or other natural language models, provide a user-friendly experience for users seeking information or initiating actions. However, they pose several unique testing challenges:",
    bullets: [
      "Unlike traditional applications where all logic is defined with explicit code, the conversational artificial intelligence used in chatbots uses NLP (natural language processing) instructions that are intrinsically vague (think of how you might try to measure conversational flow or conversational tone).",
      "Even small changes in the prompt for the LLM can cause dramatic changes in behavior. It is challenging to validate that a prompt change intended to solve a specific issue is not causing unintended problems with other responses.",
      "While traditional web UIs provide a finite set of possibilities for user interactions, AI chatbots are based on generative natural language processing and allow for infinite variations in conversation flow.",
      "Unlike traditional UI applications where user intent is clear based on the action performed in the UI, chatbots must correctly infer user intent from the conversation.",
    ],
  },
  {
    index: "what_tests_to_include_in_chatbot_testing_suite",
    question: "What tests should be included in an artificial intelligence chatbot test suite?",
    answer:
      "Three primary areas of testing should be covered in an effective chatbot test suite in addition to the standard developer-maintained validation unit tests that are executed as part of the DevOps deployment pipeline for the bot:",
    bullets: [
      "Functionality Testing: Verify the chatbot's ability to perform all intended actions to maintain the expected level of functionality and usability. Test for correct responses to various inputs, including the support of multi- pass conversational flow required for a good customer experience. Check the chatbot's handling of invalid or unexpected user inputs.",
      "Security Testing: Evaluate adherence to critical data security and privacy standards. Test for vulnerabilities to hacking or unauthorized access initiated through responses to user queries. Verify the handling of sensitive user information to ensure compatibility with internal data governance standards.",
      "Performance Testing: Evaluate the performance of the entire test suite compared to established SLAs and prior production performance benchmarks. Identify test cases that perform significantly slower than in prior chatbot versions. Perform load testing to ensure acceptable performance is sustained while the chatbot is under the expected levels of peak concurrency.",
    ],
  },
  {
    index: "what_metrics_to_measure_success_of_chatbot",
    question: "What are the metrics that measure the success of the chatbot testing process?",
    answer: "Key metrics that should be measured in automated chatbot testing include:",
    bullets: [
      "Success rate of individual test cases as measured through a semantic evaluation against all valid test baselines. The total number of failed test cases should also be reported.",
      "Overall test suite success rate compared to test suite results collected against the current production system.",
      "Response time distribution for cases in a test suite.",
      "Number and % of test cases whose response time falls below current production SLAs or a production performance baseline.",
    ],
  },
  {
    index: "how_the_time_saved_statistic_is_calculated",
    question: "How is the time saved statistic calculated?",
    answer:
      "The time saved statistic in the Analytics Dashboard is a rough estimate of the amount of time saved by using bottest.ai compared to traditional manual testing. It is calculated by summing the following times across all Suite Runs and Test Runs in your Organization (or personal account if not a part of an Organization):",
    bullets: [
      "2 minutes per completed Evaluation - this estimates the time it takes for a human evaluator to run and review a single Evaluation (including sending messages, reviewing the responses, and comparing to a Baseline or ground truth).",
      "10 minutes per completed Suite Run - this estimates the time to compile results for a completed Suite Run (including automated reports, summary of failures, and trending analytics).",
    ],
  },
];

export const PRICING_PLANS = [
  {
    productId: isDev ? "prod_RqyPL3WGPpVNdk" : "prod_RqGw6mhWOH6bg4",
    name: "Individual",
    description: "For solo testers, simple projects, or those on a budget.",
    features: [
      "1,000 Evaluations / month",
      "1 User",
      "2 Bots",
      "10 Suites",
      "6 Environments",
      "100 Tests",
      "Multi-Language Testing",
      "Performance Testing",
      "Trending Analytics",
    ],
    prices: {
      monthly: {
        id: isDev ? "price_1QxGTID0bZcitSFVjh16mr6j" : "price_1QwaOwD0bZcitSFV8gb2peTQ",
        price: 25,
        interval: "mo",
      },
      yearly: {
        id: isDev ? "price_1QxGSxD0bZcitSFVmr3wGTaZ" : "price_1QwaT7D0bZcitSFVMHGmC1f2",
        price: 240,
        interval: "yr",
        savings: "20%",
      },
    },
    is_free_tier: false,
  },
  {
    productId: isDev ? "prod_RqyRNHfE5eZmtC" : "prod_RqGxbzxoSulX5V",
    name: "Professional",
    description: "For teams and businesses who want full Test coverage.",
    features: [
      "Everything in Individual, plus...",
      "10,000 Evaluations / month",
      "5 Users",
      "10 Bots",
      "Infinite Suites",
      "Infinite Environments",
      "Infinite Tests",
      "Cloud Suite Runs",
      "Scheduled Suite Runs",
      "Adversarial Testing",
      "Suite Run Reports",
      "Test Coverage Generation",
    ],
    prices: {
      monthly: {
        id: isDev ? "price_1QxGUiD0bZcitSFVKkA0tC2T" : "price_1QwaPCD0bZcitSFVtQXTKvcN",
        price: 250,
        interval: "mo",
      },
      yearly: {
        id: isDev ? "price_1QxGUSD0bZcitSFVVvqH3Ggz" : "price_1QwaS0D0bZcitSFVcEQ2er7y",
        price: 2400,
        interval: "yr",
        savings: "20%",
      },
    },
    is_free_tier: false,
  },
  {
    productId: "NA",
    name: "Enterprise",
    description: "For those needing an enterprise-grade solution, with custom pricing.",
    features: [
      "Everything in Professional, plus...",
      "Infinite Evaluations / month",
      "Infinite Users",
      "Infinite Bots",
      "Custom Pricing",
      "Priority Support",
      "Dedicated Account Manager",
      "On-premise Deployment",
    ],
    prices: {
      monthly: {
        id: "NA",
        price: "Let's talk",
        interval: "mo",
      },
      yearly: {
        id: "NA",
        price: "Let's talk",
        interval: "yr",
      },
    },
    is_free_tier: false,
  },
];
