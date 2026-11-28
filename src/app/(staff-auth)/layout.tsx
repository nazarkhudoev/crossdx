import Image from "next/image";

/** Sign-in and invitation pages for CrossDx staff. */
export default function StaffAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-subtle">
      <header className="flex h-[76px] shrink-0 items-center gap-[16px] border-b border-line bg-white px-[20px] lg:px-[48px]">
        <Image src="/crossdx-logo.png" alt="CrossDx" width={150} height={50} priority />
        <span className="rounded-[5px] bg-teal-surface px-[10px] py-[3px] text-[12px] leading-[18px] font-medium text-teal">Staff</span>
      </header>
      <main className="flex flex-1 items-start justify-center px-[20px] pt-[64px] pb-[48px]">
        <div className="flex w-full max-w-[440px] flex-col gap-[24px] rounded-[16px] border border-line bg-white p-[28px] sm:p-[36px]">{children}</div>
      </main>
    </div>
  );
}
