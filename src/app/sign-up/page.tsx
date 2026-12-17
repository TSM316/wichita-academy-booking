import { SignUpForm } from "@/components/forms";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <div className="stack">
      <h1>Create an account</h1>
      <p>This is the account a parent or guardian uses to book for one junior.</p>
      <section className="card">
        <SignUpForm />
      </section>
      <p>
        Already have an account? <a href="/sign-in">Sign in</a>
      </p>
    </div>
  );
}
