"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Building2, Home } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { MapSummary } from "@/lib/types";
import { compact } from "@/lib/format";

const TurkeyLeafletMap = dynamic(() => import("@/components/TurkeyLeafletMap"), {
  ssr: false,
  loading: () => <div className="map-loading">Harita yükleniyor...</div>,
});

export default function MapPage() {
  const [summary, setSummary] = useState<MapSummary | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);

  useEffect(() => {
    fetch("/data/app/map_summary.json")
      .then((res) => res.json())
      .then((data: MapSummary) => setSummary(data));
  }, []);

  const city = useMemo(
    () => summary?.cities.find((item) => item.city === selectedCity) || null,
    [summary, selectedCity]
  );

  return (
    <main className="app-shell map-page">
      <header className="topbar">
        <div className="brand-lockup">
          <span className="brand-mark"><Building2 size={21} /></span>
          <div>
            <strong>TOKİ Daire Haritası</strong>
            <small>Pin sayıları proje değil, toplam daire adedidir</small>
          </div>
        </div>
        <nav className="top-actions">
          <Link className="nav-button" href="/"><ArrowLeft size={17} /> Fırsat paneli</Link>
        </nav>
      </header>

      <section className="map-layout">
        <aside className="map-side">
          <h1>Türkiye dağılımı</h1>
          <div className="side-metrics">
            <Metric label="Proje" value={compact(summary?.projectCount)} />
            <Metric label="Daire" value={compact(summary?.unitCount)} />
            <Metric label="Piyasa verisi olan" value={compact(summary?.marketStatus.available || 0)} />
          </div>
          {selectedCity ? (
            <div className="city-card">
              <button type="button" onClick={() => setSelectedCity(null)}>Tüm Türkiye</button>
              <h2>{selectedCity}</h2>
              <p>{compact(city?.unitCount)} daire · {compact(city?.projectCount)} proje</p>
              <dl>
                <div><dt>Mahalle seviyesi</dt><dd>{compact(city?.precision.neighborhood || 0)}</dd></div>
                <div><dt>İlçe seviyesi</dt><dd>{compact(city?.precision.district || 0)}</dd></div>
                <div><dt>İl seviyesi</dt><dd>{compact(city?.precision.city || 0)}</dd></div>
              </dl>
            </div>
          ) : (
            <div className="city-list">
              {summary?.cities.slice(0, 18).map((item) => (
                <button key={item.city} type="button" onClick={() => setSelectedCity(item.city)}>
                  <span>{item.city}</span>
                  <strong>{compact(item.unitCount)}</strong>
                </button>
              ))}
            </div>
          )}
        </aside>
        <section className="map-canvas">
          {summary ? (
            <TurkeyLeafletMap
              cities={summary.cities}
              locations={summary.locations}
              selectedCity={selectedCity}
              onSelectCity={setSelectedCity}
            />
          ) : (
            <div className="map-loading">Harita verisi yükleniyor...</div>
          )}
        </section>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
