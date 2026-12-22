export default function OnboardingLayout({ children }: LayoutProps<'/onboarding'>) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-12">
      <p className="text-md font-semibold tracking-tight text-fg">One Two One</p>
      <main id="main" className="glass w-full max-w-md p-6">
        {children}
      </main>
    </div>
  );
}
