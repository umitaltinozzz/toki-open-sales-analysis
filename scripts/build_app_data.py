import json
import shutil
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path


APP_ROOT = Path(__file__).resolve().parents[1]
WEB_DATA = APP_ROOT / "public" / "data"
OUT = WEB_DATA / "app"
PROJECTS_OUT = OUT / "projects"
PIPELINE_INPUT = APP_ROOT / "data-pipeline" / "input"
TOKI_PDF_BASE_URL = "https://talep.toki.gov.tr/AcikSatis/iller/ilceler"


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def require_json(path: Path, label: str):
    if not path.exists():
        raise SystemExit(
            f"Missing {label}: {path}\n"
            "Put sanitized pipeline inputs under data-pipeline/input/ before rebuilding app data."
        )
    return read_json(path)


def write_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def norm_text(value):
    if value is None:
        return ""
    text = str(value).strip().lower()
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    table = str.maketrans({"ı": "i", "İ": "i", "ğ": "g", "ü": "u", "ş": "s", "ö": "o", "ç": "c"})
    return text.translate(table)


def as_float(value):
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def as_int(value):
    number = as_float(value)
    if number is None:
        return None
    return int(round(number))


def first_sale_price(unit):
    alternatives = unit.get("alternatives") or {}
    preferred = alternatives.get("alternative_1") or {}
    price = as_float(preferred.get("sale_price"))
    if price is not None:
        return price
    for alt in alternatives.values():
        price = as_float((alt or {}).get("sale_price"))
        if price is not None:
            return price
    return None


def market_key(city, district):
    return f"{norm_text(city)}|{norm_text(district)}"


def load_market():
    market_path = PIPELINE_INPUT / "market_results.json"
    records = read_json(market_path) if market_path.exists() else []
    normalized = []
    by_area = {}
    by_tender = {}

    for row in records:
        if row.get("status") != "ok":
            continue
        city = row.get("province")
        district = row.get("district")
        record = {
            "sourceId": str(row.get("sira") or ""),
            "tender": str(row.get("ihale") or ""),
            "city": city,
            "district": district,
            "sourceLevel": row.get("source_level") or "unknown",
            "trendMonth": row.get("trend_month"),
            "saleUnitM2": as_float(row.get("unit_price_sale")),
            "rentUnitM2": as_float(row.get("unit_price_rent")),
            "salePrice": as_float(row.get("price_sale")),
            "rentPrice": as_float(row.get("price_rent")),
            "amortization": as_float(row.get("amortization")),
            "url": None,
            "fetchedAt": row.get("fetched_at"),
        }
        normalized.append(record)
        by_area[market_key(city, district)] = record
        if record["tender"]:
            by_tender.setdefault(record["tender"], record)

    return normalized, by_area, by_tender


def load_floor_market():
    floor_path = PIPELINE_INPUT / "market_floor_results.json"
    if not floor_path.exists():
        return [], {}
    rows = read_json(floor_path)
    normalized = []
    by_area_bucket = {}
    for row in rows:
        if row.get("status") != "ok":
            continue
        sale_unit = as_float(row.get("unit_price_sale"))
        if sale_unit is None:
            continue
        record = {
            "sourceId": str(row.get("sira") or ""),
            "tender": str(row.get("ihale") or ""),
            "city": row.get("province"),
            "district": row.get("district"),
            "bucket": row.get("bucket"),
            "label": row.get("label"),
            "floorNumber": row.get("floorNumber"),
            "sourceLevel": row.get("source_level") or "unknown",
            "trendMonth": row.get("trend_month"),
            "saleUnitM2": sale_unit,
            "rentUnitM2": as_float(row.get("unit_price_rent")),
            "salePrice": as_float(row.get("price_sale")),
            "rentPrice": as_float(row.get("price_rent")),
            "amortization": as_float(row.get("amortization")),
            "countSale": as_float(row.get("count_sale")),
            "countRent": as_float(row.get("count_rent")),
            "comparableAreaSale": as_float(row.get("comparable_area_sale")),
            "fetchedAt": row.get("fetched_at"),
        }
        normalized.append(record)
        by_area_bucket[(market_key(record["city"], record["district"]), record["bucket"])] = record
    return normalized, by_area_bucket


def load_floor_rent_market():
    rent_path = PIPELINE_INPUT / "market_floor_rent_results.json"
    if not rent_path.exists():
        return [], {}
    rows = read_json(rent_path)
    normalized = []
    by_area_bucket = {}
    for row in rows:
        if row.get("status") != "ok":
            continue
        rent_unit = as_float(row.get("unit_price_rent"))
        if rent_unit is None:
            continue
        record = {
            "sourceId": str(row.get("sira") or ""),
            "tender": str(row.get("ihale") or ""),
            "city": row.get("province"),
            "district": row.get("district"),
            "bucket": row.get("bucket"),
            "label": row.get("label"),
            "floorNumber": row.get("floorNumber"),
            "sourceLevel": row.get("source_level") or "unknown",
            "trendMonth": row.get("trend_month"),
            "saleUnitM2": as_float(row.get("unit_price_sale")),
            "rentUnitM2": rent_unit,
            "salePrice": as_float(row.get("price_sale")),
            "rentPrice": as_float(row.get("price_rent")),
            "amortization": as_float(row.get("amortization")),
            "countSale": as_float(row.get("count_sale")),
            "countRent": as_float(row.get("count_rent")),
            "comparableAreaSale": as_float(row.get("comparable_area_sale")),
            "fetchedAt": row.get("fetched_at"),
        }
        normalized.append(record)
        by_area_bucket[(market_key(record["city"], record["district"]), record["bucket"])] = record
    return normalized, by_area_bucket


def floor_multipliers(floor_market_records, market_by_area):
    ratios = defaultdict(list)
    for record in floor_market_records:
        base = market_by_area.get(market_key(record.get("city"), record.get("district")))
        base_unit = as_float((base or {}).get("saleUnitM2"))
        floor_unit = as_float(record.get("saleUnitM2"))
        bucket = record.get("bucket")
        if bucket and base_unit and floor_unit:
            ratios[bucket].append(floor_unit / base_unit)
    multipliers = {}
    for bucket in ("basement", "ground", "floor_1", "floor_2", "floor_3", "floor_4", "floor_5_plus"):
        values = ratios.get(bucket) or []
        multipliers[bucket] = {
            "multiplier": sum(values) / len(values) if values else 1,
            "sampleCount": len(values),
        }
    return multipliers


def find_market(project, by_area, by_tender):
    p = project.get("project") or {}
    loc = project.get("location") or {}
    extracted = loc.get("extracted") or {}
    project_match = by_area.get(market_key(p.get("city"), p.get("district")))
    extracted_match = by_area.get(market_key(extracted.get("city"), extracted.get("district")))
    return project_match or extracted_match or by_tender.get(str(p.get("tender") or ""))


def floor_bucket(value):
    text = norm_text(value).replace(" ", "")
    if not text:
        return "unknown"
    if "bodr" in text:
        return "basement"
    if "zem" in text:
        return "ground"
    digits = "".join(ch for ch in text if ch.isdigit())
    if not digits:
        return "unknown"
    floor_no = int(digits)
    if floor_no <= 1:
        return "floor_1"
    if floor_no == 2:
        return "floor_2"
    if floor_no == 3:
        return "floor_3"
    if floor_no == 4:
        return "floor_4"
    return "floor_5_plus"


def find_floor_market(project, unit, by_area_bucket):
    p = project.get("project") or {}
    loc = project.get("location") or {}
    extracted = loc.get("extracted") or {}
    bucket = floor_bucket(unit.get("floor"))
    project_key = market_key(p.get("city"), p.get("district"))
    extracted_key = market_key(extracted.get("city"), extracted.get("district"))
    return (
        by_area_bucket.get((project_key, bucket))
        or by_area_bucket.get((extracted_key, bucket))
        or None
    )


def estimated_floor_market(unit, market, multipliers):
    if not market or as_float(market.get("saleUnitM2")) is None:
        return None
    bucket = floor_bucket(unit.get("floor"))
    if bucket == "unknown":
        return None
    adjustment = multipliers.get(bucket) or {"multiplier": 1, "sampleCount": 0}
    multiplier = as_float(adjustment.get("multiplier")) or 1
    base_unit = as_float(market.get("saleUnitM2"))
    return {
        **market,
        "bucket": bucket,
        "label": floor_label(bucket),
        "sourceLevel": "estimated_floor_from_district",
        "saleUnitM2": base_unit * multiplier,
        "floorMultiplier": multiplier,
        "floorMultiplierSampleCount": adjustment.get("sampleCount") or 0,
    }


def floor_label(bucket):
    return {
        "basement": "Bodrum",
        "ground": "Zemin",
        "floor_1": "1. Kat",
        "floor_2": "2. Kat",
        "floor_3": "3. Kat",
        "floor_4": "4. Kat",
        "floor_5_plus": "5+ Kat",
    }.get(bucket)


def unit_identity(project_id, unit):
    bb = str(unit.get("bb_no") or "").strip()
    row = str(unit.get("row_no") or "").strip()
    key = bb or row or "unit"
    return f"{project_id}:{key}"


def toki_pdf_url(project_id):
    return f"{TOKI_PDF_BASE_URL}/{project_id}.pdf"


def project_location(project):
    p = project.get("project") or {}
    loc = project.get("location") or {}
    extracted = loc.get("extracted") or {}
    return {
        "city": extracted.get("city") or p.get("city") or "",
        "district": extracted.get("district") or p.get("district") or "",
        "place": extracted.get("place"),
        "placeType": extracted.get("place_type"),
        "lat": as_float(loc.get("lat")),
        "lng": as_float(loc.get("lng")),
        "precision": loc.get("precision") or "unknown",
        "confidence": as_float(loc.get("confidence")) or 0,
        "source": loc.get("source") or "",
        "query": loc.get("query") or "",
        "matchedName": loc.get("matched_name") or "",
    }


def normalize_unit(project_id, unit, market, floor_market=None, estimated_floor=None, floor_rent_market=None):
    gross = as_float(unit.get("gross_m2"))
    sale_price = first_sale_price(unit)
    pdf_unit = as_float(unit.get("unit_price_m2"))
    if pdf_unit is None and sale_price is not None and gross:
        pdf_unit = sale_price / gross

    selected_market = floor_market or estimated_floor or market
    market_unit = as_float((selected_market or {}).get("saleUnitM2"))
    estimated = market_unit * gross if market_unit is not None and gross else None
    delta = ((sale_price - estimated) / estimated * 100) if sale_price is not None and estimated else None
    unit_delta = ((pdf_unit - market_unit) / market_unit * 100) if pdf_unit is not None and market_unit else None
    selected_rent_market = floor_rent_market or floor_market or market
    rent_unit = as_float((selected_rent_market or {}).get("rentUnitM2"))
    estimated_rent = rent_unit * gross if rent_unit is not None and gross else None

    return {
        "unitId": unit_identity(project_id, unit),
        "rowNo": unit.get("row_no"),
        "bbNo": unit.get("bb_no"),
        "ada": unit.get("ada"),
        "parsel": unit.get("parsel"),
        "blockType": unit.get("block_type"),
        "block": unit.get("block_no"),
        "floor": unit.get("floor"),
        "door": unit.get("door_no"),
        "rooms": unit.get("rooms"),
        "grossM2": gross,
        "netM2": as_float(unit.get("net_m2")),
        "direction": unit.get("direction"),
        "salePrice": sale_price,
        "pdfUnitPriceM2": pdf_unit,
        "marketUnitPriceM2": market_unit,
        "marketBaseUnitPriceM2": as_float((market or {}).get("saleUnitM2")),
        "marketFloorUnitPriceM2": as_float(((floor_market or estimated_floor) or {}).get("saleUnitM2")),
        "marketRentUnitPriceM2": rent_unit,
        "marketBaseRentUnitPriceM2": as_float((market or {}).get("rentUnitM2")),
        "marketFloorRentUnitPriceM2": as_float(((floor_rent_market or floor_market) or {}).get("rentUnitM2")),
        "marketRentPrice": as_float((selected_rent_market or {}).get("rentPrice")),
        "estimatedRentPrice": estimated_rent,
        "marketAmortization": as_float((selected_rent_market or {}).get("amortization")),
        "marketRentSource": "floor" if floor_rent_market else ("district" if rent_unit is not None else "missing"),
        "marketRentSourceLevel": (selected_rent_market or {}).get("sourceLevel"),
        "marketSource": "floor" if floor_market else ("floor_estimated" if estimated_floor else ("district" if market_unit is not None else "missing")),
        "marketFloorBucket": floor_bucket(unit.get("floor")),
        "marketFloorLabel": ((floor_market or estimated_floor) or {}).get("label"),
        "marketSourceLevel": (selected_market or {}).get("sourceLevel"),
        "marketFloorMultiplier": (estimated_floor or {}).get("floorMultiplier"),
        "marketFloorMultiplierSampleCount": (estimated_floor or {}).get("floorMultiplierSampleCount"),
        "estimatedMarketPrice": estimated,
        "deltaPercent": delta,
        "unitDeltaPercent": unit_delta,
        "marketStatus": "available" if market_unit is not None else "missing",
        "marketRentStatus": "available" if rent_unit is not None else "missing",
        "alternatives": unit.get("alternatives") or {},
    }


def opportunity_from(project, location, unit):
    return {
        "unitId": unit["unitId"],
        "projectId": project["projectId"],
        "pdf": project["pdf"],
        "pdfUrl": project["pdfUrl"],
        "tender": project["tender"],
        "title": project["title"],
        "city": location["city"],
        "district": location["district"],
        "place": location["place"],
        "placeType": location["placeType"],
        "lat": location["lat"],
        "lng": location["lng"],
        "precision": location["precision"],
        "confidence": location["confidence"],
        "rooms": unit["rooms"],
        "floor": unit["floor"],
        "block": unit["block"],
        "grossM2": unit["grossM2"],
        "netM2": unit["netM2"],
        "salePrice": unit["salePrice"],
        "pdfUnitPriceM2": unit["pdfUnitPriceM2"],
        "marketUnitPriceM2": unit["marketUnitPriceM2"],
        "marketBaseUnitPriceM2": unit["marketBaseUnitPriceM2"],
        "marketFloorUnitPriceM2": unit["marketFloorUnitPriceM2"],
        "marketRentUnitPriceM2": unit["marketRentUnitPriceM2"],
        "marketBaseRentUnitPriceM2": unit["marketBaseRentUnitPriceM2"],
        "marketFloorRentUnitPriceM2": unit["marketFloorRentUnitPriceM2"],
        "marketRentPrice": unit["marketRentPrice"],
        "estimatedRentPrice": unit["estimatedRentPrice"],
        "marketAmortization": unit["marketAmortization"],
        "marketRentSource": unit["marketRentSource"],
        "marketRentSourceLevel": unit["marketRentSourceLevel"],
        "marketSource": unit["marketSource"],
        "marketFloorBucket": unit["marketFloorBucket"],
        "marketFloorLabel": unit["marketFloorLabel"],
        "marketSourceLevel": unit["marketSourceLevel"],
        "marketFloorMultiplier": unit["marketFloorMultiplier"],
        "marketFloorMultiplierSampleCount": unit["marketFloorMultiplierSampleCount"],
        "estimatedMarketPrice": unit["estimatedMarketPrice"],
        "deltaPercent": unit["deltaPercent"],
        "unitDeltaPercent": unit["unitDeltaPercent"],
        "marketStatus": unit["marketStatus"],
        "marketRentStatus": unit["marketRentStatus"],
    }


def main():
    all_path = PIPELINE_INPUT / "raw_projects.json"
    source = require_json(all_path, "raw project parse data")
    market_records, market_by_area, market_by_tender = load_market()
    floor_market_records, floor_market_by_area_bucket = load_floor_market()
    floor_rent_market_records, floor_rent_market_by_area_bucket = load_floor_rent_market()
    multipliers = floor_multipliers(floor_market_records, market_by_area)

    if OUT.exists():
        shutil.rmtree(OUT)
    PROJECTS_OUT.mkdir(parents=True, exist_ok=True)

    opportunities = []
    projects = []
    location_groups = {}
    city_groups = {}
    status_counts = Counter()

    for raw in source.get("items", []):
        raw_units = raw.get("units") or []
        if not raw_units:
            continue

        project_id = str(raw.get("id"))
        p = raw.get("project") or {}
        location = project_location(raw)
        market = find_market(raw, market_by_area, market_by_tender)
        units = []
        for unit in raw_units:
            real_floor_market = find_floor_market(raw, unit, floor_market_by_area_bucket)
            real_floor_rent_market = find_floor_market(raw, unit, floor_rent_market_by_area_bucket)
            fallback_floor_market = None if real_floor_market else estimated_floor_market(unit, market, multipliers)
            units.append(normalize_unit(project_id, unit, market, real_floor_market, fallback_floor_market, real_floor_rent_market))
        for unit in units:
            status_counts[unit["marketStatus"]] += 1

        project = {
            "projectId": project_id,
            "pdf": raw.get("pdf"),
            "pdfUrl": toki_pdf_url(project_id),
            "title": raw.get("title") or p.get("description"),
            "tender": str(p.get("tender") or ""),
            "city": p.get("city") or location["city"],
            "district": p.get("district") or location["district"],
            "description": p.get("description") or "",
            "location": location,
            "summary": raw.get("summary") or {},
            "market": market or None,
            "marketStatus": "available" if market and market.get("saleUnitM2") is not None else "missing",
            "units": units,
        }
        write_json(PROJECTS_OUT / f"{project_id}.json", project)
        projects.append(project)

        for unit in units:
            opportunities.append(opportunity_from(project, location, unit))

        precision = location["precision"] or "unknown"
        city_key = norm_text(location["city"] or project["city"])
        city = city_groups.setdefault(city_key, {
            "city": location["city"] or project["city"],
            "lat": location["lat"],
            "lng": location["lng"],
            "projectCount": 0,
            "unitCount": 0,
            "precision": Counter(),
            "market": Counter(),
        })
        city["projectCount"] += 1
        city["unitCount"] += len(units)
        city["precision"][precision] += len(units)
        city["market"][project["marketStatus"]] += len(units)
        if city["lat"] is None and location["lat"] is not None:
            city["lat"] = location["lat"]
            city["lng"] = location["lng"]

        lat = location["lat"]
        lng = location["lng"]
        loc_key = f"{round(lat or 0, 4)}|{round(lng or 0, 4)}|{city_key}|{norm_text(location['district'])}|{norm_text(location.get('place'))}"
        group = location_groups.setdefault(loc_key, {
            "locationId": loc_key,
            "city": location["city"] or project["city"],
            "district": location["district"] or project["district"],
            "place": location["place"],
            "placeType": location["placeType"],
            "lat": lat,
            "lng": lng,
            "projectCount": 0,
            "unitCount": 0,
            "precision": Counter(),
            "market": Counter(),
            "projects": [],
        })
        group["projectCount"] += 1
        group["unitCount"] += len(units)
        group["precision"][precision] += len(units)
        group["market"][project["marketStatus"]] += len(units)
        group["projects"].append({
            "projectId": project_id,
            "pdf": project["pdf"],
            "pdfUrl": project["pdfUrl"],
            "title": project["title"],
            "tender": project["tender"],
            "unitCount": len(units),
            "marketStatus": project["marketStatus"],
        })

    opportunities.sort(key=lambda row: (
        0 if row["marketStatus"] == "available" else 1,
        row["deltaPercent"] if row["deltaPercent"] is not None else 999999,
        row["pdfUnitPriceM2"] if row["pdfUnitPriceM2"] is not None else 999999999,
    ))

    map_summary = {
        "generatedFrom": "raw_pdf_parse + market_results",
        "projectCount": len(projects),
        "unitCount": len(opportunities),
        "marketStatus": dict(status_counts),
        "cities": [
            {
                **{k: v for k, v in city.items() if k not in ("precision", "market")},
                "precision": dict(city["precision"]),
                "market": dict(city["market"]),
            }
            for city in sorted(city_groups.values(), key=lambda row: row["unitCount"], reverse=True)
        ],
        "locations": [
            {
                **{k: v for k, v in group.items() if k not in ("precision", "market")},
                "precision": dict(group["precision"]),
                "market": dict(group["market"]),
            }
            for group in sorted(location_groups.values(), key=lambda row: row["unitCount"], reverse=True)
        ],
    }

    market_payload = {
        "generatedFrom": "market_results + market_floor_results + market_floor_rent_results",
        "recordCount": len(market_records),
        "floorRecordCount": len(floor_market_records),
        "floorRentRecordCount": len(floor_rent_market_records),
        "floorMultipliers": multipliers,
        "records": market_records,
        "floorRecords": floor_market_records,
        "floorRentRecords": floor_rent_market_records,
    }

    write_json(OUT / "opportunities.json", opportunities)
    write_json(OUT / "map_summary.json", map_summary)
    write_json(OUT / "market.json", market_payload)

    if len(projects) != 259:
        raise SystemExit(f"Expected 259 projects, got {len(projects)}")
    if len(opportunities) != 18705:
        raise SystemExit(f"Expected 18705 units, got {len(opportunities)}")

    print(f"projects={len(projects)} units={len(opportunities)} market={dict(status_counts)}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
