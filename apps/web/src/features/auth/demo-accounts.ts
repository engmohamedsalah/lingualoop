export interface DemoAccount {
  label: string;
  email: string;
  password: string;
}

const LOCAL_DEMO_ACCOUNTS: DemoAccount[] = [
  { label: "System Admin", email: "admin@lingualoop.dev", password: "password123" },
  { label: "Teacher", email: "nancy@lingualoop.dev", password: "password123" },
  { label: "Student", email: "ahmed@lingualoop.dev", password: "password123" },
];

export function demoAccountsForEnvironment(environment: string | undefined): DemoAccount[] {
  return environment === "production" ? [] : LOCAL_DEMO_ACCOUNTS;
}
