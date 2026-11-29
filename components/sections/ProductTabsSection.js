import { settingsOf } from "./parts";
import ProductTabsClient from "./ProductTabsClient";

function ProductTabsSection({ section, data = {}, ctx = {}, attrs = {} }) {
  if (!ProductTabsSection.shows(section, data)) return null;
  const s = settingsOf(section);
  const tabs = Array.isArray(data.tabs) ? data.tabs.filter((t) => Array.isArray(t?.products) && t.products.length > 0) : [];

  return (
    <section data-sec={ctx.secKey} {...attrs} data-part="section" className="py-sf-section">
      {s.title ? (
        <h2 data-part="section-heading" className="mb-4 font-display text-2xl font-bold tracking-tight">
          {s.title}
        </h2>
      ) : null}
      <ProductTabsClient tabs={tabs} showQuickAdd={s.show_quick_add !== false} />
    </section>
  );
}

ProductTabsSection.shows = (_section, data = {}) =>
  Array.isArray(data.tabs) && data.tabs.some((t) => Array.isArray(t?.products) && t.products.length > 0);

ProductTabsSection.hiddenReason = (section, data = {}) => {
  const s = settingsOf(section);
  const picked = Array.isArray(s.collections) ? s.collections.length : 0;
  if (!picked) return "Pick collections for these tabs so shoppers can browse products here.";
  if (!ProductTabsSection.shows(section, data)) return "None of the selected collections currently have visible products.";
  return null;
};

export default ProductTabsSection;
