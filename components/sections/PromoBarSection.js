import { linkHref } from "@/lib/registry/settings";
import { settingsOf } from "./parts";
import PromoBarClient from "./PromoBarClient";

function PromoBarSection({ section, ctx = {}, attrs = {} }) {
  if (!PromoBarSection.shows(section)) return null;
  const s = settingsOf(section);
  const messages = Array.isArray(s.messages) ? s.messages.map((m) => String(m || "").trim()).filter(Boolean) : [];
  const href = linkHref(s.link);

  return (
    <section data-sec={ctx.secKey} {...attrs} className="py-2">
      <PromoBarClient
        messages={messages}
        mode={typeof s.mode === "string" ? s.mode : "marquee"}
        href={href}
        countdownHours={Number(s.countdown_hours) || 6}
        dismissible={s.dismissible !== false}
      />
    </section>
  );
}

PromoBarSection.shows = (section) => {
  const s = settingsOf(section);
  return Array.isArray(s.messages) && s.messages.some((m) => typeof m === "string" && m.trim().length > 0);
};

export default PromoBarSection;
