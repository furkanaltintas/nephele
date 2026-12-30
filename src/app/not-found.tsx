import Link from "next/link";

export default function NotFound() {
  return (
    <main className="screen px-[clamp(1.25rem,4.5vw,5rem)] pt-24 pb-6">
      <h1 className="text-(length:--text-title) font-bold">This piece is missing</h1>
      <p className="mt-5 mb-8 max-w-[40ch]">The page you want may have torn off the portrait. Check the address or start over.</p>
      <Link href="/" className="btn">
        Back to the start
      </Link>
    </main>
  );
}
