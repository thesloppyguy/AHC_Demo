import Link from "next/link";

export default function NotFound() {
	return (
		<div className="flex h-screen flex-col items-center justify-center">
			<h1 className="font-bold text-5xl">404</h1>
			<p className="mt-2 text-2xl">Page not found</p>
			<Link className="mt-4 underline" href="/app">
				Go to app
			</Link>
		</div>
	);
}
