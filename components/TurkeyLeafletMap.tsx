"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapCity, MapLocation } from "@/lib/types";

const cityIcon = (count: number, selected: boolean) =>
  L.divIcon({
    className: "",
    html: `<span class="leaflet-city-pin ${selected ? "is-selected" : ""}"><i>${count}</i></span>`,
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  });

const locationIcon = (count: number) =>
  L.divIcon({
    className: "",
    html: `<span class="leaflet-location-pin"><i>${count}</i></span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });

function MapFocus({ selectedCity, cities }: { selectedCity: string | null; cities: MapCity[] }) {
  const map = useMap();
  const selected = cities.find((city) => city.city === selectedCity);

  useMemo(() => {
    if (selected?.lat && selected.lng) {
      map.flyTo([selected.lat, selected.lng], 9, { duration: 0.7 });
    } else {
      map.flyTo([39.1, 35.2], 6, { duration: 0.7 });
    }
  }, [map, selected]);

  return null;
}

export default function TurkeyLeafletMap({
  cities,
  locations,
  selectedCity,
  onSelectCity,
}: {
  cities: MapCity[];
  locations: MapLocation[];
  selectedCity: string | null;
  onSelectCity: (city: string | null) => void;
}) {
  const visibleCities = useMemo(
    () => cities.filter((city) => Number.isFinite(city.lat) && Number.isFinite(city.lng)),
    [cities]
  );

  const visibleLocations = useMemo(
    () =>
      locations.filter(
        (location) =>
          selectedCity &&
          location.city === selectedCity &&
          Number.isFinite(location.lat) &&
          Number.isFinite(location.lng)
      ),
    [locations, selectedCity]
  );

  return (
    <MapContainer
      center={[39.1, 35.2]}
      zoom={6}
      minZoom={5}
      maxZoom={13}
      scrollWheelZoom
      zoomControl
      className="leaflet-map"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapFocus selectedCity={selectedCity} cities={visibleCities} />

      {visibleCities.map((city) => (
        <Marker
          key={city.city}
          position={[city.lat!, city.lng!]}
          icon={cityIcon(city.unitCount, selectedCity === city.city)}
          eventHandlers={{ click: () => onSelectCity(city.city) }}
        >
          <Tooltip direction="top" offset={[0, -20]}>
            <strong>{city.city}</strong>
            <br />
            {city.unitCount} daire · {city.projectCount} proje
            <br />
            Mahalle {city.precision.neighborhood || 0} · İlçe {city.precision.district || 0} · İl {city.precision.city || 0}
          </Tooltip>
        </Marker>
      ))}

      {visibleLocations.map((location) => (
        <Marker
          key={location.locationId}
          position={[location.lat!, location.lng!]}
          icon={locationIcon(location.unitCount)}
        >
          <Popup>
            <div className="popup-table">
              <strong>{location.district}{location.place ? ` / ${location.place}` : ""}</strong>
              <span>{location.unitCount} daire · {location.projectCount} proje</span>
              <span>Konum: Mahalle {location.precision.neighborhood || 0} · İlçe {location.precision.district || 0} · İl {location.precision.city || 0}</span>
              <table>
                <tbody>
                  {location.projects.map((project) => (
                    <tr key={project.projectId}>
                      <td><a href={project.pdfUrl} target="_blank" rel="noreferrer">Satış listesi</a></td>
                      <td>{project.unitCount}</td>
                      <td>{project.marketStatus === "available" ? "Piyasa var" : "Eksik"}</td>
                      <td>
                        <Link href={`/?project=${project.projectId}`}>Aç</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Popup>
        </Marker>
      ))}

      {visibleLocations.map((location) => (
        <CircleMarker
          key={`${location.locationId}-halo`}
          center={[location.lat!, location.lng!]}
          radius={18}
          pathOptions={{ color: "#16d6c5", fillColor: "#16d6c5", fillOpacity: 0.05, weight: 1 }}
        />
      ))}
    </MapContainer>
  );
}
