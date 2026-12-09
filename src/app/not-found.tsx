import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <main className="mx-auto max-w-xl px-6 py-20 text-center">
        <Link href="/" className="text-xl font-bold text-purple-300">Next Movie</Link>
        <h1 className="mt-6 text-3xl font-bold">Page not found</h1>
        <div className="mt-6 flex justify-center gap-6 text-purple-200">
          <Link href="/" className="underline">Open the picker</Link>
          <Link href="/genres" className="underline">Browse genres</Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
