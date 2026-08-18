import UniversalLogin from "@/app/components/UniversalLogin";

export default function LoginPage() {
  return (
    <main className="mx-auto max-w-lg p-6">
      <h1 className="mb-4 text-2xl font-bold">Login</h1>

      <UniversalLogin
        mode="modal"
        providers={["google", "facebook", "line"]}
        appKey="project-a"
        authBaseUrl="https://casual-probably-dingo.ngrok-free.app"
        // authBaseUrl=""
        returnTo="/landing"
        title="Sign in"
        subtitle="Choose how you want to continue"
      />
    </main>
  );
}
