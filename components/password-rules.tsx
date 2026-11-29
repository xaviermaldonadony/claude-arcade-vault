import { PASSWORD_MIN_LENGTH, passwordRules, type PasswordRuleId } from '@/lib/auth';

// Labels are the rule names shown in the arcade pixel font (SPEC 14, step 4).
const LABELS: Record<PasswordRuleId, string> = {
  length: `${PASSWORD_MIN_LENGTH}+ CHARACTERS`,
  lower: 'LOWERCASE',
  upper: 'UPPERCASE',
  digit: 'DIGIT',
  symbol: 'SYMBOL',
};

// Rule list under a new password field. Met rules are green. Unmet rules are dim grey,
// and magenta after a failed submit (failed = true). Empty input shows every rule dim.
export function PasswordRules({
  password,
  failed = false,
}: {
  password: string;
  failed?: boolean;
}) {
  return (
    <ul className="pw-rules" aria-label="Password rules">
      {passwordRules(password).map((rule) => (
        <li key={rule.id} className={rule.met ? 'met' : failed ? 'failed' : undefined}>
          {LABELS[rule.id]}
          <span className="sr-only">{rule.met ? ' (met)' : ' (not met)'}</span>
        </li>
      ))}
    </ul>
  );
}
