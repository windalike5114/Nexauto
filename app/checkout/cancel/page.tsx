import Link from "next/link";

export default function CheckoutCancelPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 lg:px-8">
      <div className="rounded-lg border border-black/10 bg-white p-8 shadow-panel">
        <h1 className="text-3xl font-black sm:text-4xl">Payment cancelled</h1>
        <p className="mt-4 leading-7 text-steel">No payment was taken. You can adjust the cart and try again.</p>
        <Link href="/cart" className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded bg-ink px-5 py-3 font-black text-white sm:w-auto">
          Return to cart
        </Link>
      </div>
    </main>
  );
}
