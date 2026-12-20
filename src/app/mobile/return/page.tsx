export const metadata = { title: "Return to Next Movie", robots: { index: false, follow: false } };

export default async function MobileReturn({ searchParams }: { searchParams: Promise<{ cancel?: string }> }) {
  const canceled = (await searchParams).cancel === "1";
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-white">
      <h1 className="text-2xl font-bold">{canceled ? "Checkout canceled" : "Return to Next Movie"}</h1>
      <p className="mt-4 text-gray-300">
        {canceled ? "You can close this tab and keep using your free picks." :
          "Open the app again to check your plan. If payment is still processing, check Settings in a moment."}
      </p>
    </main>
  );
}
