export default function DisclaimerBanner() {
  return (
    <div
      role="note"
      className="border-t-[3px] border-b border-ink py-2.5 font-serif text-note italic text-ink"
    >
      <div className="mx-auto flex max-w-page gap-4 px-14 max-md:px-4">
        <span className="shrink-0 font-sans text-label not-italic font-semibold tracking-[0.14em] text-ink uppercase">
          Avertissement
        </span>
        <p className="m-0">
          Outil pédagogique — simulation indicative. Ne constitue ni un conseil en
          investissement ni une consultation fiscale. Le conseil relève du CGP.
        </p>
      </div>
    </div>
  );
}
