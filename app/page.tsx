"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, Building2, Filter, Map, Search, X } from "lucide-react";
import type { MarketStatus, Opportunity, Precision, ProjectDetail, UnitDetail } from "@/lib/types";
import { compact, decimal, money, percent } from "@/lib/format";

type Filters = {
  city: string;
  district: string;
  place: string;
  rooms: string;
  floor: string;
  block: string;
  grossMin: string;
  grossMax: string;
  priceMin: string;
  priceMax: string;
  unitMin: string;
  unitMax: string;
  minAdvantage: string;
  precision: string;
  marketStatus: string;
  query: string;
};

const emptyFilters: Filters = {
  city: "",
  district: "",
  place: "",
  rooms: "",
  floor: "",
  block: "",
  grossMin: "",
  grossMax: "",
  priceMin: "",
  priceMax: "",
  unitMin: "",
  unitMax: "",
  minAdvantage: "",
  precision: "",
  marketStatus: "",
  query: "",
};

const precisionLabels: Record<Precision | "all", string> = {
  all: "Tümü",
  project: "Proje",
  neighborhood: "Mahalle",
  town: "Belde",
  village: "Köy",
  district: "İlçe",
  city: "İl",
  unknown: "Bilinmiyor",
};

function uniq(rows: Opportunity[], key: keyof Opportunity) {
  return Array.from(new Set(rows.map((row) => row[key]).filter(Boolean).map(String))).sort((a, b) =>
    a.localeCompare(b, "tr")
  );
}

function asNumber(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function contains(row: Opportunity, query: string) {
  if (!query.trim()) return true;
  const text = `${row.title} ${row.city} ${row.district} ${row.place || ""} ${row.block || ""} ${row.rooms || ""}`.toLocaleLowerCase("tr-TR");
  return text.includes(query.toLocaleLowerCase("tr-TR"));
}

function passesNumber(value: number | null, minText: string, maxText: string) {
  const min = asNumber(minText);
  const max = asNumber(maxText);
  if (min === null && max === null) return true;
  if (value === null) return false;
  if (min !== null && value < min) return false;
  if (max !== null && value > max) return false;
  return true;
}

function opportunityScore(row: Opportunity) {
  if (row.marketStatus === "missing" || row.deltaPercent === null) return 999999;
  return row.deltaPercent;
}

export default function Page() {
  const [rows, setRows] = useState<Opportunity[]>([]);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [selected, setSelected] = useState<Opportunity | null>(null);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    fetch("/data/app/opportunities.json")
      .then((res) => res.json())
      .then((data: Opportunity[]) => {
        setRows(data);
        setSelected(data[0] || null);
      });
  }, []);

  useEffect(() => {
    if (!selected) return;
    setLoadingDetail(true);
    fetch(`/data/app/projects/${selected.projectId}.json`)
      .then((res) => res.json())
      .then((data: ProjectDetail) => setProject(data))
      .finally(() => setLoadingDetail(false));
  }, [selected]);

  const options = useMemo(() => {
    const scoped = rows.filter((row) => (!filters.city || row.city === filters.city));
    return {
      cities: uniq(rows, "city"),
      districts: uniq(scoped, "district"),
      places: uniq(scoped, "place"),
      rooms: uniq(rows, "rooms"),
      floors: uniq(rows, "floor"),
      blocks: uniq(scoped, "block"),
    };
  }, [rows, filters.city]);

  const filtered = useMemo(() => {
    return rows
      .filter((row) => {
        if (filters.city && row.city !== filters.city) return false;
        if (filters.district && row.district !== filters.district) return false;
        if (filters.place && row.place !== filters.place) return false;
        if (filters.rooms && row.rooms !== filters.rooms) return false;
        if (filters.floor && row.floor !== filters.floor) return false;
        if (filters.block && row.block !== filters.block) return false;
        if (filters.precision && row.precision !== filters.precision) return false;
        if (filters.marketStatus && row.marketStatus !== filters.marketStatus) return false;
        if (!passesNumber(row.grossM2, filters.grossMin, filters.grossMax)) return false;
        if (!passesNumber(row.salePrice, filters.priceMin, filters.priceMax)) return false;
        if (!passesNumber(row.pdfUnitPriceM2, filters.unitMin, filters.unitMax)) return false;
        const minAdvantage = asNumber(filters.minAdvantage);
        if (minAdvantage !== null) {
          if (row.deltaPercent === null || row.deltaPercent > -Math.abs(minAdvantage)) return false;
        }
        return contains(row, filters.query);
      })
      .sort((a, b) => opportunityScore(a) - opportunityScore(b));
  }, [rows, filters]);

  const selectedUnit: UnitDetail | null =
    project?.units.find((unit) => unit.unitId === selected?.unitId) || project?.units[0] || null;
  const sameProjectUnits = project?.units.filter((unit) => unit.unitId !== selectedUnit?.unitId).slice(0, 8) || [];
  const marketAvailable = selectedUnit?.marketStatus === "available";
  const visible = filtered.slice(0, 500);
  const availableCount = rows.filter((row) => row.marketStatus === "available").length;
  const missingCount = rows.length - availableCount;
  const floorMarketCount = rows.filter((row) => row.marketSource === "floor").length;
  const estimatedFloorMarketCount = rows.filter((row) => row.marketSource === "floor_estimated").length;

  function update<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function selectProjectUnit(unitId: string) {
    if (!selected) return;
    setSelected({ ...selected, unitId });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <span className="brand-mark"><Building2 size={21} /></span>
          <div>
            <strong>TOKİ Daire Fırsat Analizi</strong>
            <small>TOKİ fiyatları ve mevcut piyasa referansıyla piyasa altı fırsat paneli</small>
          </div>
        </div>
        <nav className="top-actions">
          <Link className="nav-button" href="/map"><Map size={17} /> Harita</Link>
        </nav>
      </header>

      <section className="summary-grid">
        <Metric label="Toplam daire" value={compact(rows.length)} />
        <Metric label="Piyasa verisi olan" value={compact(availableCount)} tone="good" />
        <Metric label="Gerçek kat piyasa" value={compact(floorMarketCount)} tone="good" />
        <Metric label="Tahmini kat piyasa" value={compact(estimatedFloorMarketCount)} tone="warn" />
        <Metric label="Piyasa verisi eksik" value={compact(missingCount)} tone="warn" />
      </section>

      <section className="workspace">
        <aside className="filter-panel">
          <div className="panel-title"><Filter size={16} /> Filtreler</div>
          <label className="search-box">
            <Search size={16} />
            <input value={filters.query} onChange={(event) => update("query", event.target.value)} placeholder="Proje, blok, konum ara" />
          </label>
          <Select label="İl" value={filters.city} options={options.cities} onChange={(value) => update("city", value)} />
          <Select label="İlçe" value={filters.district} options={options.districts} onChange={(value) => update("district", value)} />
          <Select label="Mahalle/Belde" value={filters.place} options={options.places} onChange={(value) => update("place", value)} />
          <Select label="Oda" value={filters.rooms} options={options.rooms} onChange={(value) => update("rooms", value)} />
          <Select label="Kat" value={filters.floor} options={options.floors} onChange={(value) => update("floor", value)} />
          <Select label="Blok" value={filters.block} options={options.blocks} onChange={(value) => update("block", value)} />
          <Range label="Brüt m²" min={filters.grossMin} max={filters.grossMax} onMin={(value) => update("grossMin", value)} onMax={(value) => update("grossMax", value)} />
          <Range label="Satış fiyatı" min={filters.priceMin} max={filters.priceMax} onMin={(value) => update("priceMin", value)} onMax={(value) => update("priceMax", value)} />
          <Range label="TOKİ m² fiyatı" min={filters.unitMin} max={filters.unitMax} onMin={(value) => update("unitMin", value)} onMax={(value) => update("unitMax", value)} />
          <label className="field">
            <span>Minimum piyasa altı fark</span>
            <input inputMode="decimal" value={filters.minAdvantage} onChange={(event) => update("minAdvantage", event.target.value)} placeholder="Örn. 10" />
          </label>
          <Select label="Konum güveni" value={filters.precision} options={Object.keys(precisionLabels).filter((key) => key !== "all")} labels={precisionLabels} onChange={(value) => update("precision", value)} />
          <Select label="Piyasa verisi" value={filters.marketStatus} options={["available", "missing"]} labels={{ available: "Var", missing: "Eksik" }} onChange={(value) => update("marketStatus", value)} />
          <button className="clear-button" type="button" onClick={() => setFilters(emptyFilters)}><X size={16} /> Temizle</button>
        </aside>

        <section className="table-panel">
          <div className="panel-head">
            <div>
              <h1>Piyasa altı fırsatlar</h1>
              <p>Varsayılan sıra: piyasa karşılaştırması olan ve en yüksek piyasa altı avantaj taşıyan daireler.</p>
            </div>
            <span>{visible.length} / {filtered.length} satır gösteriliyor</span>
          </div>
          <div className="table-scroll">
            <table className="opportunity-table">
              <thead>
                <tr>
                  <th>Konum</th>
                  <th>Daire</th>
                  <th>m²</th>
                  <th>TOKİ fiyat</th>
                  <th>TOKİ m²</th>
                  <th>Piyasa m²</th>
                  <th>Kaynak</th>
                  <th>Fark</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.unitId} className={selected?.unitId === row.unitId ? "is-selected" : ""} onClick={() => setSelected(row)}>
                    <td>
                      <strong>{row.city}</strong>
                      <span>{row.district}{row.place ? ` / ${row.place}` : ""}</span>
                    </td>
                    <td>
                      <strong>{row.rooms || "-"} · {row.floor || "-"}</strong>
                      <span>{row.block || row.title}</span>
                    </td>
                    <td>{decimal(row.grossM2, " m²")}</td>
                    <td>{money(row.salePrice)}</td>
                    <td>{money(row.pdfUnitPriceM2, "₺/m²")}</td>
                    <td>{row.marketStatus === "available" ? money(row.marketUnitPriceM2, "₺/m²") : <em>piyasa verisi eksik</em>}</td>
                    <td><SourceBadge source={row.marketSource} label={row.marketFloorLabel} /></td>
                    <td className={row.deltaPercent !== null && row.deltaPercent < 0 ? "delta-good" : ""}>{row.deltaPercent === null ? "-" : percent(row.deltaPercent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="detail-panel">
          {loadingDetail && <div className="detail-empty">Detay yükleniyor...</div>}
          {!loadingDetail && selectedUnit && project && (
            <>
              <div className="detail-title">
                <a className="pdf-link" href={project.pdfUrl} target="_blank" rel="noreferrer">TOKİ satış listesi</a>
                <h2>{selectedUnit.rooms || "-"} · {selectedUnit.block || "-"} · {selectedUnit.floor || "-"}</h2>
                <p>{project.location.city} / {project.location.district}{project.location.place ? ` / ${project.location.place}` : ""}</p>
              </div>

              <div className="comparison-grid">
                <Metric label="TOKİ satış fiyatı" value={money(selectedUnit.salePrice)} />
                <Metric label="TOKİ m² fiyatı" value={money(selectedUnit.pdfUnitPriceM2, "₺/m²")} />
                <Metric label="Piyasa m²" value={marketAvailable ? money(selectedUnit.marketUnitPriceM2, "₺/m²") : "Piyasa verisi eksik"} tone={marketAvailable ? "good" : "warn"} />
                <Metric label="Kira m²" value={selectedUnit.marketRentStatus === "available" ? money(selectedUnit.marketRentUnitPriceM2, "₺/m²") : "Kira verisi eksik"} tone={selectedUnit.marketRentStatus === "available" ? "good" : "warn"} />
                <Metric label="Piyasa kaynağı" value={sourceText(selectedUnit.marketSource, selectedUnit.marketFloorLabel)} tone={selectedUnit.marketSource === "floor" ? "good" : "warn"} />
                <Metric label="Tahmini piyasa" value={marketAvailable ? money(selectedUnit.estimatedMarketPrice) : "-"} />
                <Metric label="Tahmini kira" value={selectedUnit.marketRentStatus === "available" ? money(selectedUnit.estimatedRentPrice) : "-"} />
                <Metric label="Amortisman" value={selectedUnit.marketAmortization === null ? "-" : decimal(selectedUnit.marketAmortization, " yıl")} />
                <Metric label="Toplam fark" value={marketAvailable ? percent(selectedUnit.deltaPercent) : "-"} tone={selectedUnit.deltaPercent !== null && selectedUnit.deltaPercent < 0 ? "good" : undefined} />
                <Metric label="m² fark" value={marketAvailable ? percent(selectedUnit.unitDeltaPercent) : "-"} tone={selectedUnit.unitDeltaPercent !== null && selectedUnit.unitDeltaPercent < 0 ? "good" : undefined} />
              </div>

              {!marketAvailable && <div className="notice">Bu daire için mevcut piyasa verisi yok. Fark ve tahmini piyasa fiyatı hesaplanmadı.</div>}
              {selectedUnit.marketSource === "floor_estimated" && (
                <div className="notice">
                  Bu dairede gerçek kat bazlı piyasa kaydı yok. Kat fiyatı, mevcut kat örneklerinden çıkan çarpanla ilçe ortalamasından tahminlendi.
                </div>
              )}

              <section className="detail-section">
                <h3>Proje bilgileri</h3>
                <a className="project-description-link" href={project.pdfUrl} target="_blank" rel="noreferrer">{project.description}</a>
                <dl>
                  <div><dt>İhale</dt><dd>{project.tender}</dd></div>
                  <div><dt>Konum güveni</dt><dd>{precisionLabels[project.location.precision]} · {decimal(project.location.confidence * 100, "%")}</dd></div>
                  <div><dt>Piyasa kaynağı</dt><dd>{sourceText(selectedUnit.marketSource, selectedUnit.marketFloorLabel)} · {sourceLevelText(selectedUnit.marketSourceLevel)}</dd></div>
                  <div><dt>Kira kaynağı</dt><dd>{rentSourceText(selectedUnit.marketRentSource, selectedUnit.marketFloorLabel)} · {sourceLevelText(selectedUnit.marketRentSourceLevel)}</dd></div>
                  <div><dt>Daire sayısı</dt><dd>{project.units.length}</dd></div>
                </dl>
                <Link className="analysis-link" href={`/analysis/${project.projectId}?unit=${encodeURIComponent(selectedUnit.unitId)}`}><BarChart3 size={16} /> Detaylı daire analizi</Link>
              </section>

              <section className="detail-section">
                <h3>Ödeme alternatifleri</h3>
                <div className="mini-table">
                  {Object.entries(selectedUnit.alternatives).map(([key, alt]) => (
                    <div key={key}>
                      <strong>{paymentTitle(key, alt.down_payment_rate, alt.discounted_sale_price)}</strong>
                      <span>{paymentSummary(alt)}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="detail-section">
                <h3>Aynı projedeki diğer daireler</h3>
                <div className="mini-table">
                  {sameProjectUnits.map((unit) => (
                    <button key={unit.unitId} type="button" onClick={() => selectProjectUnit(unit.unitId)}>
                      <strong>{unit.rooms || "-"} · {unit.floor || "-"}</strong>
                      <span>{decimal(unit.grossM2, " m²")} · {money(unit.salePrice)} · {unit.deltaPercent === null ? "piyasa verisi eksik" : percent(unit.deltaPercent)}</span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
        </aside>
      </section>
    </main>
  );
}

function sourceText(source: string | null | undefined, label?: string | null) {
  if (source === "floor") return label ? `Kat bazlı piyasa (${label})` : "Kat bazlı piyasa";
  if (source === "floor_estimated") return label ? `Tahmini kat (${label})` : "Tahmini kat";
  if (source === "district") return "İlçe ortalaması";
  return "Piyasa verisi eksik";
}

function rentSourceText(source: string | null | undefined, label?: string | null) {
  if (source === "floor") return label ? `Kat bazlı kira (${label})` : "Kat bazlı kira";
  if (source === "district") return "İlçe kira ortalaması";
  return "Kira verisi eksik";
}

function sourceLevelText(level: string | null | undefined) {
  if (!level) return "-";
  if (level === "district") return "İlçe referansı";
  if (level === "district_floor") return "İlçe + kat referansı";
  if (level === "district_floor_rent") return "İlçe + kat kira referansı";
  if (level === "province_floor_rent_fallback") return "İl + kat kira referansı";
  if (level === "estimated_floor_from_district") return "İlçe verisinden tahmin";
  if (level === "province") return "İl referansı";
  return level.replaceAll("_", " ");
}

function paymentTitle(key: string, downPaymentRate?: number, discountedSalePrice?: number) {
  const number = key.replace("alternative_", "");
  if (discountedSalePrice) return `Alternatif ${number} · %8 indirimli`;
  if (downPaymentRate === 100) return `Alternatif ${number} · peşin ödeme`;
  return `Alternatif ${number} · %${decimal(downPaymentRate)} peşinat`;
}

function paymentSummary(alt: { sale_price?: number; discounted_sale_price?: number; down_payment_rate?: number; down_payment?: number; term_months?: number; installment?: number }) {
  const total = (alt.down_payment || 0) + (alt.installment || 0) * (alt.term_months || 0);
  return [
    `Satış ${money(alt.sale_price)}`,
    alt.discounted_sale_price ? `İndirimli ${money(alt.discounted_sale_price)}` : "",
    `Peşinat ${money(alt.down_payment)} (${decimal(alt.down_payment_rate, "%")})`,
    `Vade ${decimal(alt.term_months, " ay")}`,
    `Taksit ${money(alt.installment)}`,
    `Toplam ödeme ${money(total || alt.sale_price)}`,
  ].filter(Boolean).join(" · ");
}

function SourceBadge({ source, label }: { source: string; label: string | null }) {
  return <span className={`source-badge is-${source}`}>{sourceText(source, label)}</span>;
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" }) {
  return (
    <div className={`metric ${tone ? `is-${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Select({
  label,
  value,
  options,
  labels,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  labels?: Record<string, string>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Tümü</option>
        {options.map((option) => (
          <option key={option} value={option}>{labels?.[option] || option}</option>
        ))}
      </select>
    </label>
  );
}

function Range({
  label,
  min,
  max,
  onMin,
  onMax,
}: {
  label: string;
  min: string;
  max: string;
  onMin: (value: string) => void;
  onMax: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="range-row">
        <input inputMode="decimal" value={min} onChange={(event) => onMin(event.target.value)} placeholder="Min" />
        <input inputMode="decimal" value={max} onChange={(event) => onMax(event.target.value)} placeholder="Maks" />
      </div>
    </label>
  );
}
