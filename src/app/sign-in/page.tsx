import { SignInForm } from "@/components/forms";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  const demo = process.env.SEED_DEMO === "1";
  return (
    <div className="stack">
      <h1>Sign in</h1>
      <p>Use the email and password for your family account.</p>
      <section className="card">
        <SignInForm />
      </section>
      <p>
        New here? <a href="/sign-up">Create an account</a>
      </p>
      {demo ? (
        <aside className="card">
          <h2>Sample accounts on this computer</h2>
          <p>Owner: {process.env.SEED_ADMIN_EMAIL} / {process.env.SEED_ADMIN_PASSWORD}</p>
          <p>Family: maria.alvarez@example.com / {process.env.SEED_DEMO_PASSWORD}</p>
          <p className="fine">Desk: desk@example.com / {process.env.SEED_DEMO_PASSWORD}</p>
        </aside>
      ) : null}
    </div>
  );
}
