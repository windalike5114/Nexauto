import { AccountPageContent } from "@/components/account/page-content";
import {authContinuationPath} from '@/src/interface/auth';

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ mode?: string;next?:string }> }) {
  const params = await searchParams;
  const initialMode = params.mode === "sign-up" ? "sign-up" : "sign-in";

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto mb-8 max-w-2xl text-center">
        
        <h1 className="text-4xl font-black">My Account</h1>
        
      </div>
      <AccountPageContent initialMode={initialMode} returnTo={authContinuationPath(params.next)} />
    </main>
  );
}
