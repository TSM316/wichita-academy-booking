"use client";

import { useActionState } from "react";
import { signIn, signUp, updatePassword } from "@/app/actions";

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="stack">
      {state?.error ? <p className="banner bad" role="alert">{state.error}</p> : null}
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className="btn full" type="submit" disabled={pending}>{pending ? "Signing in" : "Sign in"}</button>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, null);
  return (
    <form action={action} className="stack">
      {state?.error ? <p className="banner bad" role="alert">{state.error}</p> : null}
      <label>
        Parent or guardian name
        <input name="parentName" autoComplete="name" required maxLength={80} />
      </label>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Phone
        <input name="phone" type="tel" autoComplete="tel" inputMode="tel" required />
      </label>
      <label>
        Junior's name
        <input name="juniorName" required maxLength={80} />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <label>
        Confirm password
        <input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <p className="fine">Use at least 10 characters. One junior per account. For two juniors, create two accounts.</p>
      <button className="btn full" type="submit" disabled={pending}>{pending ? "Creating account" : "Create account"}</button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, null);
  return (
    <form action={action} className="stack">
      {state?.error ? <p className="banner bad" role="alert">{state.error}</p> : null}
      <label>
        Current password
        <input name="current" type="password" autoComplete="current-password" required />
      </label>
      <label>
        New password
        <input name="password" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <label>
        Confirm new password
        <input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </label>
      <button className="btn full" type="submit" disabled={pending}>{pending ? "Saving" : "Update password"}</button>
    </form>
  );
}
