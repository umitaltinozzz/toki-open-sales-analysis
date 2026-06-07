"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { MarketSource, ProjectDetail, UnitDetail } from "@/lib/types";
import { decimal, money, percent } from "@/lib/format";

type GroupRow = {
  key: string;
  count: number;
  avgGross: number | null;
  avgPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  avgPdfUnit: number | null;
  avgDelta: number | null;
  sourceMix: Record<string, number>;
};

type PaymentRow = {
  key: string;
  label: string;
  count: number;
  avgSale: number | null;
  avgDown: number | null;
  minDown: number | null;
  maxDown: number | null;
  avgTerm: number | null;
  avgInstallment: number | null;
  downPaymentRate: number | null;
  hasDiscountedSale: boolean;
};

type PaymentProjection = {
  initialInstallment: number | null;
  finalInstallment: number | null;
  installmentTotal: number | null;
  totalWithDownPayment: number | null;
  paymentToRentRatio: number | null;
};

const paymentScenarios = [
  { key: "fixed", label: "Sabit", annualRate: 0 },
  { key: "low", label: "Düşük", annualRate: 20 },
  { key: "base", label: "Orta", annualRate: 35 },
  { key: "high", label: "Yüksek", annualRate: 50 },
];

function values(rows: UnitDetail[], pick: (unit: UnitDetail) => number | null | undefined) {
  return rows.map(pick).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
}

function avg(numbers: number[]) {
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
}

function min(numbers: number[]) {
  return numbers.length ? Math.min(...numbers) : null;
}

function max(numbers: number[]) {
  return numbers.length ? Math.max(...numbers) : null;
}

function ratio(value: number | null | undefined, maximum: number | null | undefined) {
  if (!value || !maximum) return 0;
  return Math.max(3, Math.min(100, (value / maximum) * 100));
}

function projectPayment(installment: number | null | undefined, term: number | null | undefined, downPayment: number | null | undefined, annualIncreaseRate: number, estimatedRent?: number | null): PaymentProjection {
  if (!installment || !term || term <= 0) {
    return {
      initialInstallment: installment || null,
      finalInstallment: installment || null,
      installmentTotal: installment && term === 0 ? 0 : null,
      totalWithDownPayment: downPayment || null,
      paymentToRentRatio: installment && estimatedRent ? (estimatedRent / installment) * 100 : null,
    };
  }

  const semiAnnualRate = Math.sqrt(1 + annualIncreaseRate / 100) - 1;
  let installmentTotal = 0;
  let finalInstallment = installment;

  for (let month = 1; month <= term; month += 1) {
    const period = Math.floor((month - 1) / 6);
    const current = installment * Math.pow(1 + semiAnnualRate, period);
    installmentTotal += current;
    finalInstallment = current;
  }

  return {
    initialInstallment: installment,
    finalInstallment,
    installmentTotal,
    totalWithDownPayment: installmentTotal + (downPayment || 0),
    paymentToRentRatio: estimatedRent ? (estimatedRent / installment) * 100 : null,
  };
}

function labelSource(source: MarketSource | string | null | undefined) {
  if (source === "floor") return "Kat bazlı piyasa";
  if (source === "floor_estimated") return "Tahmini kat";
  if (source === "district") return "İlçe ortalaması";
  return "Eksik";
}

function precisionText(precision: string | null | undefined) {
  if (precision === "project") return "Proje";
  if (precision === "neighborhood") return "Mahalle";
  if (precision === "town") return "Belde";
  if (precision === "village") return "Köy";
  if (precision === "district") return "İlçe";
  if (precision === "city") return "İl";
  return "Bilinmiyor";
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

function summarize(rows: UnitDetail[], key: string): GroupRow {
  const salePrices = values(rows, (unit) => unit.salePrice);
  const gross = values(rows, (unit) => unit.grossM2);
  const pdfUnits = values(rows, (unit) => unit.pdfUnitPriceM2);
  const deltas = values(rows, (unit) => unit.deltaPercent);
  const sourceMix = rows.reduce<Record<string, number>>((acc, unit) => {
    const source = labelSource(unit.marketSource);
    acc[source] = (acc[source] || 0) + 1;
    return acc;
  }, {});

  return {
    key,
    count: rows.length,
    avgGross: avg(gross),
    avgPrice: avg(salePrices),
    minPrice: min(salePrices),
    maxPrice: max(salePrices),
    avgPdfUnit: avg(pdfUnits),
    avgDelta: avg(deltas),
    sourceMix,
  };
}

function groupBy(rows: UnitDetail[], pick: (unit: UnitDetail) => string | null | undefined) {
  const groups = new Map<string, UnitDetail[]>();
  rows.forEach((unit) => {
    const key = pick(unit) || "Bilinmiyor";
    groups.set(key, [...(groups.get(key) || []), unit]);
  });
  return Array.from(groups.entries())
    .map(([key, units]) => summarize(units, key))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, "tr"));
}

function paymentRows(units: UnitDetail[]) {
  const groups = new Map<string, Array<{ sale?: number; discounted?: number; down?: number; downRate?: number; term?: number; installment?: number }>>();
  units.forEach((unit) => {
    Object.entries(unit.alternatives || {}).forEach(([key, alt]) => {
      groups.set(key, [
        ...(groups.get(key) || []),
        {
          sale: alt.sale_price,
          discounted: alt.discounted_sale_price,
          down: alt.down_payment,
          downRate: alt.down_payment_rate,
          term: alt.term_months,
          installment: alt.installment,
        },
      ]);
    });
  });

  return Array.from(groups.entries()).map(([key, rows]): PaymentRow => {
    const sales = rows.map((row) => row.sale).filter((value): value is number => typeof value === "number");
    const discounted = rows.map((row) => row.discounted).filter((value): value is number => typeof value === "number");
    const downs = rows.map((row) => row.down).filter((value): value is number => typeof value === "number");
    const downRates = rows.map((row) => row.downRate).filter((value): value is number => typeof value === "number");
    const terms = rows.map((row) => row.term).filter((value): value is number => typeof value === "number");
    const installments = rows.map((row) => row.installment).filter((value): value is number => typeof value === "number");
    const downPaymentRate = avg(downRates);
    return {
      key,
      label: paymentPlanLabel(key, downPaymentRate, Boolean(discounted.length)),
      count: rows.length,
      avgSale: avg(sales),
      avgDown: avg(downs),
      minDown: min(downs),
      maxDown: max(downs),
      avgTerm: avg(terms),
      avgInstallment: avg(installments),
      downPaymentRate,
      hasDiscountedSale: Boolean(discounted.length),
    };
  });
}

function sourceDistribution(units: UnitDetail[]) {
  return units.reduce<Record<string, number>>((acc, unit) => {
    const source = labelSource(unit.marketSource);
    acc[source] = (acc[source] || 0) + 1;
    return acc;
  }, {});
}

function rankBy(units: UnitDetail[], selected: UnitDetail, pick: (unit: UnitDetail) => number | null | undefined, direction: "asc" | "desc" = "asc") {
  const ranked = units
    .filter((unit) => typeof pick(unit) === "number")
    .sort((a, b) => {
      const left = pick(a) || 0;
      const right = pick(b) || 0;
      return direction === "asc" ? left - right : right - left;
    });
  const index = ranked.findIndex((unit) => unit.unitId === selected.unitId);
  return { rank: index >= 0 ? index + 1 : null, total: ranked.length };
}

function rankText(rank: { rank: number | null; total: number }) {
  return rank.rank ? `${rank.rank} / ${rank.total}` : "-";
}

function similarUnits(units: UnitDetail[], selected: UnitDetail) {
  return units
    .filter((unit) => unit.unitId !== selected.unitId)
    .map((unit) => {
      const grossGap = unit.grossM2 !== null && selected.grossM2 !== null ? Math.abs(unit.grossM2 - selected.grossM2) : 999;
      const roomPenalty = unit.rooms === selected.rooms ? 0 : 100;
      const floorPenalty = unit.marketFloorBucket === selected.marketFloorBucket ? 0 : 20;
      return { unit, score: grossGap + roomPenalty + floorPenalty };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 8)
    .map((row) => row.unit);
}

export default function AnalysisPage({ params }: { params: { projectId: string } }) {
  const searchParams = useSearchParams();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [error, setError] = useState("");
  const [annualIncreaseRate, setAnnualIncreaseRate] = useState(35);

  useEffect(() => {
    fetch(`/data/app/projects/${params.projectId}.json`)
      .then((res) => {
        if (!res.ok) throw new Error("Proje verisi bulunamadı");
        return res.json();
      })
      .then((data: ProjectDetail) => setProject(data))
      .catch((err: Error) => setError(err.message));
  }, [params.projectId]);

  const requestedUnitId = searchParams.get("unit");
  const selectedUnit = project?.units.find((unit) => unit.unitId === requestedUnitId) || null;
  const unitNotFound = Boolean(project && requestedUnitId && !selectedUnit);

  const analysis = useMemo(() => {
    if (!project) return null;
    const units = project.units;
    const salePrices = values(units, (unit) => unit.salePrice);
    const pdfUnits = values(units, (unit) => unit.pdfUnitPriceM2);
    const marketUnits = values(units, (unit) => unit.marketUnitPriceM2);
    const rentUnits = values(units, (unit) => unit.marketRentUnitPriceM2);
    const estimatedRents = values(units, (unit) => unit.estimatedRentPrice);
    const amortizations = values(units, (unit) => unit.marketAmortization);
    const deltas = values(units, (unit) => unit.deltaPercent);
    const best = units.filter((unit) => unit.deltaPercent !== null).sort((a, b) => (a.deltaPercent || 0) - (b.deltaPercent || 0))[0] || null;
    const expensive = units.filter((unit) => unit.deltaPercent !== null).sort((a, b) => (b.deltaPercent || 0) - (a.deltaPercent || 0))[0] || null;

    return {
      price: {
        minSale: min(salePrices),
        avgSale: avg(salePrices),
        maxSale: max(salePrices),
        minPdfUnit: min(pdfUnits),
        avgPdfUnit: avg(pdfUnits),
        maxPdfUnit: max(pdfUnits),
      },
      market: {
        avgMarketUnit: avg(marketUnits),
        avgRentUnit: avg(rentUnits),
        avgEstimatedRent: avg(estimatedRents),
        avgAmortization: avg(amortizations),
        avgDelta: avg(deltas),
        best,
        expensive,
      },
      rooms: groupBy(units, (unit) => unit.rooms),
      floors: groupBy(units, (unit) => unit.floor),
      blocks: groupBy(units, (unit) => unit.block).slice(0, 20),
      payments: paymentRows(units),
      sourceMix: sourceDistribution(units),
      selected: selectedUnit
        ? {
            unit: selectedUnit,
            priceRank: rankBy(units, selectedUnit, (unit) => unit.salePrice),
            unitPriceRank: rankBy(units, selectedUnit, (unit) => unit.pdfUnitPriceM2),
            advantageRank: rankBy(units, selectedUnit, (unit) => unit.deltaPercent),
            sameBlock: units.filter((unit) => unit.unitId !== selectedUnit.unitId && unit.block === selectedUnit.block).slice(0, 8),
            sameFloor: units.filter((unit) => unit.unitId !== selectedUnit.unitId && unit.floor === selectedUnit.floor).slice(0, 8),
            similar: similarUnits(units, selectedUnit),
          }
        : null,
    };
  }, [project, selectedUnit]);

  if (error) {
    return (
      <main className="app-shell">
        <div className="analysis-empty">{error}</div>
      </main>
    );
  }

  if (!project || !analysis) {
    return (
      <main className="app-shell">
        <div className="analysis-empty">Analiz yükleniyor...</div>
      </main>
    );
  }

  return (
    <main className="app-shell analysis-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <Link className="nav-button" href="/"><ArrowLeft size={17} /> Panele dön</Link>
          <div>
            <strong>{project.location.city} / {project.location.district} proje analizi</strong>
            <small>{project.units.length} daire üzerinden hesaplanan proje içi fiyat ve piyasa referansı özeti</small>
          </div>
        </div>
        <nav className="top-actions">
          <a className="nav-button" href={project.pdfUrl} target="_blank" rel="noreferrer">TOKİ satış listesi <ExternalLink size={16} /></a>
        </nav>
      </header>

      <section className="analysis-hero">
        <div>
          <a className="pdf-link" href={project.pdfUrl} target="_blank" rel="noreferrer">TOKİ satış listesi</a>
          <h1>{analysis.selected ? "Daire analizi" : project.title}</h1>
          <p>{project.description}</p>
        </div>
        <dl>
          <div><dt>İhale</dt><dd>{project.tender || "-"}</dd></div>
          <div><dt>Konum güveni</dt><dd>{precisionText(project.location.precision)} · {decimal(project.location.confidence * 100, "%")}</dd></div>
          <div><dt>Piyasa ayı</dt><dd>{project.market?.trendMonth || "-"}</dd></div>
          <div><dt>Piyasa kaynağı</dt><dd>{sourceLevelText(project.market?.sourceLevel)}</dd></div>
        </dl>
      </section>

      {unitNotFound && <div className="analysis-notice">Seçili daire bulunamadı. Proje genel analizi gösteriliyor.</div>}

      {analysis.selected && (
        <>
          <section className="summary-grid analysis-summary">
            <MetricCard label="Daire" value={`${analysis.selected.unit.rooms || "-"} · ${analysis.selected.unit.block || "-"} · ${analysis.selected.unit.floor || "-"}`} />
            <MetricCard label="TOKİ satış" value={money(analysis.selected.unit.salePrice)} />
            <MetricCard label="TOKİ m²" value={money(analysis.selected.unit.pdfUnitPriceM2, "₺/m²")} />
            <MetricCard label="Piyasa m²" value={money(analysis.selected.unit.marketUnitPriceM2, "₺/m²")} />
            <MetricCard label="Tahmini kira" value={money(analysis.selected.unit.estimatedRentPrice)} />
            <MetricCard label="Fark" value={percent(analysis.selected.unit.deltaPercent)} />
          </section>

          <section className="analysis-grid">
            <AnalysisCard title="Seçili daire özeti">
              <MetricList rows={[
                ["Blok", analysis.selected.unit.block || "-"],
                ["Kat / Kapı", `${analysis.selected.unit.floor || "-"} / ${analysis.selected.unit.door || "-"}`],
                ["Oda", analysis.selected.unit.rooms || "-"],
                ["Brüt / Net", `${decimal(analysis.selected.unit.grossM2, " m²")} / ${decimal(analysis.selected.unit.netM2, " m²")}`],
                ["Cephe", analysis.selected.unit.direction || "-"],
                ["Bağımsız bölüm", analysis.selected.unit.bbNo || "-"],
              ]} />
            </AnalysisCard>

            <AnalysisCard title="Piyasa karşılaştırması">
              <MetricList rows={[
                ["Tahmini piyasa", money(analysis.selected.unit.estimatedMarketPrice)],
                ["Kira m²", money(analysis.selected.unit.marketRentUnitPriceM2, "₺/m²")],
                ["Tahmini kira", money(analysis.selected.unit.estimatedRentPrice)],
                ["Amortisman", analysis.selected.unit.marketAmortization === null ? "-" : decimal(analysis.selected.unit.marketAmortization, " yıl")],
                ["Toplam fark", percent(analysis.selected.unit.deltaPercent)],
                ["m² fark", percent(analysis.selected.unit.unitDeltaPercent)],
                ["Kaynak", labelSource(analysis.selected.unit.marketSource)],
                ["Kat etiketi", analysis.selected.unit.marketFloorLabel || "-"],
                ["Çarpan örnek sayısı", analysis.selected.unit.marketFloorMultiplierSampleCount === null ? "-" : decimal(analysis.selected.unit.marketFloorMultiplierSampleCount)],
              ]} />
            </AnalysisCard>

            <AnalysisCard title="Proje içi konum">
              <MetricList rows={[
                ["Satış fiyatı sırası", rankText(analysis.selected.priceRank)],
                ["m² fiyat sırası", rankText(analysis.selected.unitPriceRank)],
                ["Avantaj sırası", rankText(analysis.selected.advantageRank)],
                ["Aynı blok karşılaştırma", `${analysis.selected.sameBlock.length} daire`],
                ["Aynı kat karşılaştırma", `${analysis.selected.sameFloor.length} daire`],
                ["Benzer daire", `${analysis.selected.similar.length} daire`],
              ]} />
            </AnalysisCard>
          </section>

          <UnitTable title="Benzer daireler" rows={analysis.selected.similar} />
          <UnitTable title="Aynı bloktaki yakın kayıtlar" rows={analysis.selected.sameBlock} />
          <UnitTable title="Aynı kattaki yakın kayıtlar" rows={analysis.selected.sameFloor} />
          <PaymentDetail unit={analysis.selected.unit} annualIncreaseRate={annualIncreaseRate} onAnnualIncreaseRate={setAnnualIncreaseRate} />
        </>
      )}

      <section className="summary-grid analysis-summary">
        <MetricCard label="Daire" value={decimal(project.units.length)} />
        <MetricCard label="Ort. satış" value={money(analysis.price.avgSale)} />
        <MetricCard label="Ort. TOKİ m²" value={money(analysis.price.avgPdfUnit, "₺/m²")} />
        <MetricCard label="Ort. piyasa m²" value={money(analysis.market.avgMarketUnit, "₺/m²")} />
        <MetricCard label="Ort. kira" value={money(analysis.market.avgEstimatedRent)} />
        <MetricCard label="Ort. fark" value={percent(analysis.market.avgDelta)} />
      </section>

      <section className="analysis-grid visual-grid">
        <MarketComparisonVisual
          pdfUnit={analysis.price.avgPdfUnit}
          marketUnit={analysis.market.avgMarketUnit}
          delta={analysis.market.avgDelta}
        />
        <BreakdownVisual title="Oda tipi dağılımı" rows={analysis.rooms.slice(0, 6)} valueLabel={(row) => `${decimal(row.count)} daire`} />
        <PaymentVisual rows={analysis.payments} annualIncreaseRate={annualIncreaseRate} />
      </section>

      <section className="analysis-grid">
        <AnalysisCard title="Proje fiyat özeti">
          <MetricList rows={[
            ["Min satış", money(analysis.price.minSale)],
            ["Ortalama satış", money(analysis.price.avgSale)],
            ["Maks satış", money(analysis.price.maxSale)],
            ["Min TOKİ m²", money(analysis.price.minPdfUnit, "₺/m²")],
            ["Ortalama TOKİ m²", money(analysis.price.avgPdfUnit, "₺/m²")],
            ["Maks TOKİ m²", money(analysis.price.maxPdfUnit, "₺/m²")],
          ]} />
        </AnalysisCard>

        <AnalysisCard title="Piyasa karşılaştırması">
          <MetricList rows={[
            ["Piyasa m²", money(analysis.market.avgMarketUnit, "₺/m²")],
            ["Kira m²", money(analysis.market.avgRentUnit, "₺/m²")],
            ["Ortalama tahmini kira", money(analysis.market.avgEstimatedRent)],
            ["Ortalama amortisman", analysis.market.avgAmortization === null ? "-" : decimal(analysis.market.avgAmortization, " yıl")],
            ["Ortalama fark", percent(analysis.market.avgDelta)],
            ["En avantajlı", describeUnit(analysis.market.best)],
            ["En sınırlı fark", describeUnit(analysis.market.expensive)],
          ]} />
        </AnalysisCard>

        <AnalysisCard title="Veri güveni">
          <MetricList rows={[
            ["Lokasyon", `${precisionText(project.location.precision)} · ${decimal(project.location.confidence * 100, "%")}`],
            ...Object.entries(analysis.sourceMix).map(([key, count]) => [key, `${count} daire`] as [string, string]),
          ]} />
        </AnalysisCard>
      </section>

      <GroupedTable title="Oda tipi kırılımı" rows={analysis.rooms} />
      <GroupedTable title="Kat kırılımı" rows={analysis.floors} />
      <GroupedTable title="Blok kırılımı" rows={analysis.blocks} />

      <section className="analysis-card">
        <h2>Ödeme analizi</h2>
        <ScenarioSelector value={annualIncreaseRate} onChange={setAnnualIncreaseRate} />
        <div className="analysis-note">
          Taksit tutarları PDF'deki başlangıç taksitleridir. Senaryo hesabı, seçilen yıllık artış varsayımını 6 ayda bir bileşik artışa çevirerek tahmini son taksit ve toplam ödeme üretir. Bu resmi ödeme planı değildir.
        </div>
        <div className="analysis-table-wrap">
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Daire adedi</th>
                <th>Ortalama liste fiyatı</th>
                <th>Ortalama peşinat</th>
                <th>Peşinat aralığı</th>
                <th>Ortalama vade</th>
                <th>Ortalama başlangıç taksidi</th>
                <th>Senaryo son taksit</th>
                <th>Senaryo toplam ödeme</th>
              </tr>
            </thead>
            <tbody>
              {analysis.payments.map((row) => {
                const projection = projectPayment(row.avgInstallment, row.avgTerm, row.avgDown, annualIncreaseRate, analysis.market.avgEstimatedRent);
                return (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td>{decimal(row.count)}</td>
                    <td>{money(row.avgSale)}</td>
                    <td>{money(row.avgDown)}</td>
                    <td>{money(row.minDown)} - {money(row.maxDown)}</td>
                    <td>{decimal(row.avgTerm, " ay")}</td>
                    <td>{money(row.avgInstallment)}</td>
                    <td>{money(projection.finalInstallment)}</td>
                    <td>{money(projection.totalWithDownPayment)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function describeUnit(unit: UnitDetail | null) {
  if (!unit) return "-";
  return `${unit.rooms || "-"} · ${unit.block || "-"} · ${unit.floor || "-"} · ${money(unit.salePrice)} · ${percent(unit.deltaPercent)}`;
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function MarketComparisonVisual({ pdfUnit, marketUnit, delta }: { pdfUnit: number | null; marketUnit: number | null; delta: number | null }) {
  const maximum = max([pdfUnit || 0, marketUnit || 0]);
  return (
    <section className="analysis-card visual-card">
      <h2>m² fiyat karşılaştırması</h2>
      <div className="bar-list">
        <BarRow label="TOKİ m²" value={money(pdfUnit, "₺/m²")} width={ratio(pdfUnit, maximum)} tone="base" />
        <BarRow label="Piyasa m²" value={money(marketUnit, "₺/m²")} width={ratio(marketUnit, maximum)} tone="market" />
      </div>
      <div className={delta !== null && delta < 0 ? "visual-callout is-good" : "visual-callout"}>
        <span>Ortalama fark</span>
        <strong>{percent(delta)}</strong>
      </div>
    </section>
  );
}

function BreakdownVisual({ title, rows, valueLabel }: { title: string; rows: GroupRow[]; valueLabel: (row: GroupRow) => string }) {
  const maximum = max(rows.map((row) => row.count));
  return (
    <section className="analysis-card visual-card">
      <h2>{title}</h2>
      <div className="bar-list">
        {rows.map((row) => (
          <BarRow key={row.key} label={row.key} value={valueLabel(row)} width={ratio(row.count, maximum)} tone="count" />
        ))}
      </div>
    </section>
  );
}

function PaymentVisual({ rows, annualIncreaseRate }: { rows: PaymentRow[]; annualIncreaseRate: number }) {
  const totals = rows.map((row) => projectPayment(row.avgInstallment, row.avgTerm, row.avgDown, annualIncreaseRate).totalWithDownPayment || 0);
  const maximum = max(totals);
  return (
    <section className="analysis-card visual-card">
      <h2>Ödeme planı özeti</h2>
      <div className="bar-list">
        {rows.map((row) => {
          const projection = projectPayment(row.avgInstallment, row.avgTerm, row.avgDown, annualIncreaseRate);
          return (
            <BarRow
              key={row.key}
              label={row.label}
              value={money(projection.totalWithDownPayment)}
              width={ratio(projection.totalWithDownPayment, maximum)}
              tone="payment"
            />
          );
        })}
      </div>
      <p className="visual-footnote">%{decimal(annualIncreaseRate)} yıllık artış varsayımıyla peşinat dahil tahmini toplam ödeme.</p>
    </section>
  );
}

function ScenarioSelector({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="scenario-panel">
      <div className="scenario-head">
        <div>
          <strong>Taksit artış senaryosu</strong>
          <span>Yıllık varsayım 6 ayda bir bileşik artışa çevrilir.</span>
        </div>
        <strong>%{decimal(value)}</strong>
      </div>
      <div className="scenario-buttons">
        {paymentScenarios.map((scenario) => (
          <button
            key={scenario.key}
            type="button"
            className={value === scenario.annualRate ? "is-selected" : ""}
            onClick={() => onChange(scenario.annualRate)}
          >
            {scenario.label}
            <span>%{scenario.annualRate}</span>
          </button>
        ))}
      </div>
      <label className="scenario-slider">
        <span>Özel yıllık artış</span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </label>
    </div>
  );
}

function BarRow({ label, value, width, tone }: { label: string; value: string; width: number; tone: "base" | "market" | "count" | "payment" }) {
  return (
    <div className="bar-row">
      <div className="bar-row-head">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="bar-track">
        <span className={`bar-fill is-${tone}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function AnalysisCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="analysis-card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function MetricList({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="analysis-list">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function UnitTable({ title, rows }: { title: string; rows: UnitDetail[] }) {
  if (!rows.length) {
    return (
      <section className="analysis-card">
        <h2>{title}</h2>
        <div className="analysis-empty compact">Karşılaştırılabilir daire yok.</div>
      </section>
    );
  }

  return (
    <section className="analysis-card">
      <h2>{title}</h2>
      <div className="analysis-table-wrap">
        <table className="analysis-table">
          <thead>
            <tr>
              <th>Daire</th>
              <th>m²</th>
              <th>TOKİ fiyat</th>
              <th>Piyasa</th>
              <th>Fark</th>
              <th>Kaynak</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((unit) => (
              <tr key={unit.unitId}>
                <td>{unit.rooms || "-"} · {unit.block || "-"} · {unit.floor || "-"}</td>
                <td>{decimal(unit.grossM2, " m²")}</td>
                <td>{money(unit.salePrice)}</td>
                <td>{money(unit.estimatedMarketPrice)}</td>
                <td>{percent(unit.deltaPercent)}</td>
                <td>{labelSource(unit.marketSource)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PaymentDetail({ unit, annualIncreaseRate, onAnnualIncreaseRate }: { unit: UnitDetail; annualIncreaseRate: number; onAnnualIncreaseRate: (value: number) => void }) {
  const alternatives = Object.entries(unit.alternatives || {});

  return (
    <section className="analysis-card">
      <h2>Daire ödeme analizi</h2>
      <ScenarioSelector value={annualIncreaseRate} onChange={onAnnualIncreaseRate} />
      <div className="analysis-note">
        Taksitler başlangıç tutarıdır. Senaryo hesabı resmi ödeme planı yerine seçilen yıllık artış varsayımını kullanır; gerçek artış oranları dönemsel memur maaşı artışına göre değişebilir.
      </div>
      {alternatives.length ? (
        <div className="analysis-table-wrap">
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Alternatif</th>
                <th>Fiyat</th>
                <th>İndirimli fiyat</th>
                <th>Peşinat</th>
                <th>Vade</th>
                <th>Başlangıç taksidi</th>
                <th>Senaryo son taksit</th>
                <th>Senaryo toplam ödeme</th>
                <th>Kira / ilk taksit</th>
              </tr>
            </thead>
            <tbody>
              {alternatives.map(([key, alt]) => {
                const projection = projectPayment(alt.installment, alt.term_months, alt.down_payment, annualIncreaseRate, unit.estimatedRentPrice);
                return (
                  <tr key={key}>
                    <td>{paymentTitle(key, alt.down_payment_rate, alt.discounted_sale_price)}</td>
                    <td>{money(alt.sale_price)}</td>
                    <td>{alt.discounted_sale_price ? money(alt.discounted_sale_price) : "-"}</td>
                    <td>{money(alt.down_payment)} ({decimal(alt.down_payment_rate, "%")})</td>
                    <td>{decimal(alt.term_months, " ay")}</td>
                    <td>{money(alt.installment)}</td>
                    <td>{money(projection.finalInstallment)}</td>
                    <td>{money(projection.totalWithDownPayment)}</td>
                    <td>{percent(projection.paymentToRentRatio)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="analysis-empty compact">Ödeme alternatifi yok.</div>
      )}
    </section>
  );
}

function paymentTitle(key: string, downPaymentRate?: number, discountedSalePrice?: number) {
  const number = key.replace("alternative_", "");
  if (discountedSalePrice) return `Alternatif ${number} · %8 indirimli`;
  if (downPaymentRate === 100) return `Alternatif ${number} · peşin ödeme`;
  return `Alternatif ${number} · %${decimal(downPaymentRate)} peşinat`;
}

function paymentPlanLabel(key: string, downPaymentRate?: number | null, hasDiscountedSale?: boolean) {
  const number = key.replace("alternative_", "");
  if (hasDiscountedSale) return `Alternatif ${number} · indirimli satış`;
  if (downPaymentRate === 100) return `Alternatif ${number} · peşin ödeme`;
  return `Alternatif ${number} · %${decimal(downPaymentRate)} peşinat`;
}

function GroupedTable({ title, rows }: { title: string; rows: GroupRow[] }) {
  return (
    <section className="analysis-card">
      <h2>{title}</h2>
      <div className="analysis-table-wrap">
        <table className="analysis-table">
          <thead>
            <tr>
              <th>Kırılım</th>
              <th>Adet</th>
              <th>Ort. m²</th>
              <th>Ort. fiyat</th>
              <th>Fiyat aralığı</th>
              <th>Ort. TOKİ m²</th>
              <th>Ort. fark</th>
              <th>Kaynak</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>{row.key}</td>
                <td>{decimal(row.count)}</td>
                <td>{decimal(row.avgGross, " m²")}</td>
                <td>{money(row.avgPrice)}</td>
                <td>{money(row.minPrice)} - {money(row.maxPrice)}</td>
                <td>{money(row.avgPdfUnit, "₺/m²")}</td>
                <td>{percent(row.avgDelta)}</td>
                <td>{Object.entries(row.sourceMix).map(([key, count]) => `${key}: ${count}`).join(" · ") || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
