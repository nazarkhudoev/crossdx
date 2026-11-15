import { CircleHelp, HeartPulse } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

type ShellProps = {
  /** Small uppercase label above the workspace, e.g. "PATIENT SIGN UP". */
  context: string;
  /** Centre the content vertically (short forms) or start from the top (long forms). */
  align?: "center" | "top";
  /** Which account prompt to show under the workspace; none once signed in. */
  prompt?: "log-in" | "sign-up" | "none";
  children: React.ReactNode;
};

export function RegistrationShell({ context, align = "center", prompt = "log-in", children }: ShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="flex h-[96px] shrink-0 items-center border-b border-line px-[24px] md:px-[48px]">
        <Link href="/" aria-label="CrossDx home">
          <Image src="/crossdx-logo.png" alt="CrossDx" width={219} height={73} priority />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-[24px] px-[16px] pt-[40px] pb-[48px] md:px-[60px] xl:px-[120px]">
        <div className="flex items-center justify-between gap-[16px]">
          <div className="flex items-center gap-[8px] text-teal">
            <HeartPulse size={17} strokeWidth={1.75} />
            <p className="text-[13px] leading-[20px] font-medium">{context}</p>
          </div>
          <p className="hidden text-[13px] leading-[20px] text-body sm:block">
            A few simple steps. A more connected you.
          </p>
        </div>

        <section
          className={`flex min-h-[640px] flex-1 justify-center rounded-[24px] border border-line bg-white p-[20px] shadow-onboarding sm:p-[40px] xl:min-h-[872px] ${
            align === "center" ? "items-center" : "items-start"
          }`}
        >
          {children}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-[12px] text-[13px] leading-[20px] text-body">
          {prompt === "log-in" && (
            <p>
              Already have an account?{" "}
              <Link href="/log-in" className="font-semibold text-link hover:underline">
                Log in
              </Link>
            </p>
          )}
          {prompt === "sign-up" && (
            <p>
              New to CrossDx?{" "}
              <Link href="/sign-up" className="font-semibold text-link hover:underline">
                Create an account
              </Link>
            </p>
          )}
          {prompt === "none" && <span />}
          <p className="flex items-center gap-[7px]">
            <CircleHelp size={16} strokeWidth={1.75} />
            <span>
              Need a hand?{" "}
              <a href="mailto:support@crossdx.example" className="font-semibold text-link hover:underline">
                Contact support
              </a>
            </span>
          </p>
        </div>
      </main>
    </div>
  );
}
