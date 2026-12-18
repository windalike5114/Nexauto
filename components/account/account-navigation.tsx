import type { AccountSectionId } from "@/src/interface/account";
import { accountSections } from "@/src/interface/account";

export function AccountNavigation({
  activeSection,
  setActiveSection
}: {
  activeSection: AccountSectionId;
  setActiveSection: (section: AccountSectionId) => void;
}) {
  return (
    <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
      {accountSections.map((section) => (
        <button
          key={section.id}
          type="button"
          aria-pressed={activeSection===section.id}
          onClick={() => setActiveSection(section.id)}
          className={`inline-flex min-h-11 shrink-0 items-center rounded px-4 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
            activeSection === section.id ? "bg-ink text-white" : "bg-zinc-100 text-steel hover:bg-zinc-200"
          }`}
        >
          {section.label}
        </button>
      ))}
    </div>
  );
}
