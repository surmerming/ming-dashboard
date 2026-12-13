from __future__ import annotations

import csv
import io
import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

ROOT = Path(__file__).resolve().parent
DATA_FILE = ROOT / "data" / "services.json"
META_FILE = ROOT / "data" / "dataset_meta.json"
COMPANIES_FILE = ROOT / "data" / "companies.json"
router = APIRouter(prefix="/api/wool", tags=["羊毛情报"])


@lru_cache(maxsize=3)
def read_json(path: Path, modified_at: int) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def load_data() -> tuple[list[dict], dict]:
    return (
        read_json(DATA_FILE, DATA_FILE.stat().st_mtime_ns),
        read_json(META_FILE, META_FILE.stat().st_mtime_ns),
    )


def load_companies() -> list[dict]:
    return read_json(COMPANIES_FILE, COMPANIES_FILE.stat().st_mtime_ns)


def apply_filters(rows: list[dict], p: dict) -> list[dict]:
    view = p.get("view") or "all"
    q = (p.get("q") or "").strip().lower()
    group = p.get("group") or ""
    region = p.get("region") or ""
    category = p.get("category") or ""
    free_type = p.get("free_type") or ""
    confidence = p.get("confidence") or ""
    company = p.get("company") or ""
    min_score = int(p.get("min_score") or 1)

    result = []
    for r in rows:
        if view == "free" and not r["has_free"]:
            continue
        if view == "paid" and not r["paid_price"]:
            continue
        if view == "permanent" and not (r["has_free"] and r["is_permanent"]):
            continue
        if view == "limited" and not (r["has_free"] and r["is_limited"]):
            continue
        if group and r["group"] != group:
            continue
        if region and r["region"] != region:
            continue
        if category and r["category"] != category:
            continue
        if free_type and r["free_type"] != free_type:
            continue
        if confidence and r["confidence"] != confidence:
            continue
        if company and r.get("company") != company:
            continue
        if r["wool_score"] < min_score:
            continue
        if q:
            haystack = " ".join(
                [
                    r["platform"],
                    r["service"],
                    r["tips"],
                    r["free_quota"],
                    r["paid_price"] or "",
                    r["category"],
                    r["group"],
                ]
            ).lower()
            if q not in haystack:
                continue
        result.append(r)
    return result


def sort_rows(rows: list[dict], sort: str) -> list[dict]:
    if sort == "platform":
        return sorted(rows, key=lambda r: (r["platform"], -r["wool_score"], r["service"]))
    if sort == "confidence":
        rank = {"high": 3, "medium": 2, "low": 1}
        return sorted(
            rows, key=lambda r: (-rank.get(r["confidence"], 0), -r["wool_score"], r["platform"])
        )
    if sort == "limited":
        return sorted(
            rows, key=lambda r: (not r["is_limited"], -r["wool_score"], r["platform"])
        )
    # 默认按羊毛指数
    return sorted(
        rows, key=lambda r: (-r["wool_score"], r["group"], r["platform"], r["service"])
    )


@router.get("/health")
def health() -> dict:
    services, meta = load_data()
    return {
        "status": "ok",
        "service": "wool-intel-api",
        "total": len(services),
        "company_total": len(load_companies()),
        "as_of": meta.get("as_of"),
    }


@router.get("/meta")
def get_meta() -> dict:
    services, meta = load_data()

    def facet(field: str) -> list[dict]:
        counts: dict[str, int] = {}
        for r in services:
            counts[r[field]] = counts.get(r[field], 0) + 1
        return [
            {"value": k, "count": v}
            for k, v in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
        ]

    return {
        **meta,
        "facets": {
            "group": facet("group"),
            "region": facet("region"),
            "category": facet("category"),
            "free_type": facet("free_type"),
            "confidence": facet("confidence"),
            "company": facet("company"),
        },
    }


@router.get("/stats")
def get_stats() -> dict:
    services, meta = load_data()
    free = [r for r in services if r["has_free"]]
    groups: dict[str, int] = {}
    regions: dict[str, int] = {}
    platforms: dict[str, int] = {}
    free_types: dict[str, int] = {}
    for r in services:
        groups[r["group"]] = groups.get(r["group"], 0) + 1
        regions[r["region"]] = regions.get(r["region"], 0) + 1
        platforms[r["platform"]] = platforms.get(r["platform"], 0) + 1
        if r["has_free"]:
            free_types[r["free_type"]] = free_types.get(r["free_type"], 0) + 1
    return {
        "as_of": meta.get("as_of"),
        "total": len(services),
        "platform_count": len(platforms),
        "company_count": len(load_companies()),
        "free_count": len(free),
        "paid_count": sum(1 for r in services if r["paid_price"]),
        "permanent_free_count": sum(1 for r in free if r["is_permanent"]),
        "limited_count": sum(1 for r in free if r["is_limited"]),
        "five_star_count": sum(1 for r in free if r["wool_score"] == 5),
        "high_confidence_count": sum(1 for r in services if r["confidence"] == "high"),
        "groups": groups,
        "regions": regions,
        "free_types": free_types,
        "top_platforms": sorted(platforms.items(), key=lambda kv: (-kv[1], kv[0]))[:12],
    }


@router.get("/services")
def list_services(
    view: str = Query("all", description="all | free | paid | permanent | limited"),
    q: str = Query(""),
    group: str = Query(""),
    region: str = Query(""),
    category: str = Query(""),
    free_type: str = Query(""),
    confidence: str = Query(""),
    company: str = Query(""),
    min_score: int = Query(1, ge=1, le=5),
    sort: str = Query("score", description="score | platform | confidence | limited"),
) -> dict:
    services, meta = load_data()
    params = {
        "view": view,
        "q": q,
        "group": group,
        "region": region,
        "category": category,
        "free_type": free_type,
        "confidence": confidence,
        "company": company,
        "min_score": min_score,
    }
    rows = sort_rows(apply_filters(services, params), sort)
    return {
        "total": len(rows),
        "dataset_total": len(services),
        "view": view,
        "as_of": meta.get("as_of"),
        "items": rows,
    }


@router.get("/ranking")
def ranking(limit: int = Query(10, ge=1, le=50)) -> dict:
    services, _ = load_data()
    free = [r for r in services if r["has_free"]]
    top = sorted(
        free,
        key=lambda r: (-r["wool_score"], r["is_limited"], -len(r["tips"]), r["platform"]),
    )[:limit]
    return {"total": len(top), "items": top}


@router.get("/services/{service_id}")
def get_service(service_id: str) -> dict:
    services, _ = load_data()
    for r in services:
        if r["id"] == service_id:
            return r
    raise HTTPException(status_code=404, detail="未找到该情报条目")


@router.get("/companies")
def list_companies(
    view: str = Query("all", description="all | free | paid"),
    q: str = Query("", description="可搜公司名、别名与旗下产品名"),
    region: str = Query(""),
    sort: str = Query("free", description="free | product | paid | name"),
) -> dict:
    """公司维度：每家公司的产品数、免费产品数、有付费价产品数与羊毛画像。"""
    companies = load_companies()
    services, _ = load_data()
    product_index: dict[str, list[str]] = {}
    for row in services:
        product_index.setdefault(row.get("company_id", ""), []).append(
            " ".join([row["platform"], row["service"], row["category"], row["free_quota"]])
        )

    keyword = q.strip().lower()
    rows = []
    for company in companies:
        if view == "free" and not company["has_free"]:
            continue
        if view == "paid" and not company["has_paid"]:
            continue
        if region and company["region"] != region:
            continue
        if keyword:
            haystack = " ".join(
                [company["name"], company["aliases"], *product_index.get(company["id"], [])]
            ).lower()
            if keyword not in haystack:
                continue
        rows.append(company)

    if sort == "product":
        rows.sort(key=lambda c: (-c["product_count"], c["name"]))
    elif sort == "paid":
        rows.sort(key=lambda c: (-c["paid_count"], -c["product_count"], c["name"]))
    elif sort == "name":
        rows.sort(key=lambda c: c["name"])
    else:
        rows.sort(key=lambda c: (-c["free_count"], -c["product_count"], c["name"]))
    return {"total": len(rows), "view": view, "items": rows}


@router.get("/companies/{company_id}")
def get_company(company_id: str) -> dict:
    """公司详情：旗下全部产品，并按免费 / 付费分组。"""
    company = next((c for c in load_companies() if c["id"] == company_id), None)
    if company is None:
        raise HTTPException(status_code=404, detail="未找到该公司")
    services, _ = load_data()
    rows = [r for r in services if r.get("company_id") == company_id]
    return {
        "company": company,
        "all_services": rows,
        "free_services": [r for r in rows if r["has_free"]],
        "paid_services": [r for r in rows if r["paid_price"]],
    }


@router.get("/export-companies.csv")
def export_companies_csv(
    view: str = Query("all"),
    q: str = Query(""),
    region: str = Query(""),
) -> StreamingResponse:
    data = list_companies(view=view, q=q, region=region, sort="free")
    columns = [
        ("name", "公司"),
        ("region", "地区"),
        ("aliases", "旗下品牌 / 别名"),
        ("product_count", "产品数"),
        ("free_count", "有免费额度产品数"),
        ("paid_count", "有付费价产品数"),
        ("permanent_free_count", "长期免费数"),
        ("limited_count", "限时数"),
        ("five_star_count", "五星羊毛数"),
        ("avg_score", "平均羊毛指数"),
        ("top_free_service", "代表免费产品"),
        ("site", "官网"),
    ]
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([label for _, label in columns])
    for company in data["items"]:
        writer.writerow([company.get(key, "") for key, _ in columns])
    buf.seek(0)
    return StreamingResponse(
        iter(["\ufeff" + buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="wool-companies.csv"'
        },
    )


@router.get("/export.csv")
def export_csv(
    view: str = Query("all"),
    q: str = Query(""),
    group: str = Query(""),
    region: str = Query(""),
    category: str = Query(""),
    free_type: str = Query(""),
    confidence: str = Query(""),
    min_score: int = Query(1, ge=1, le=5),
    quick: str = Query("all"),
) -> StreamingResponse:
    services, _ = load_data()
    rows = apply_filters(
        services,
        {
            "view": view,
            "q": q,
            "group": group,
            "region": region,
            "category": category,
            "free_type": free_type,
            "confidence": confidence,
            "min_score": min_score,
        },
    )
    if quick == "permanent":
        rows = [r for r in rows if r["has_free"] and r["is_permanent"]]
    elif quick == "limited":
        rows = [r for r in rows if r["has_free"] and r["is_limited"]]
    elif quick == "top":
        rows = [r for r in rows if r["wool_score"] == 5]
    elif quick == "verified":
        rows = [r for r in rows if r["confidence"] == "high"]
    rows = sort_rows(rows, "score")
    columns = [
        ("platform", "平台"),
        ("service", "服务/模型"),
        ("group", "板块"),
        ("category", "品类"),
        ("region", "地区"),
        ("free_type", "免费类型"),
        ("free_quota", "免费额度"),
        ("paid_price", "付费价格"),
        ("unit", "计费单位"),
        ("wool_score", "羊毛指数"),
        ("is_limited", "限时"),
        ("confidence", "置信度"),
        ("tips", "薅羊毛要点"),
        ("url", "官方链接"),
        ("as_of", "核实日期"),
    ]
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([label for _, label in columns])
    for r in rows:
        record = []
        for key, _ in columns:
            value = r[key]
            if key == "is_limited":
                record.append("是" if value else "否")
            else:
                record.append("" if value is None else value)
        writer.writerow(record)
    buf.seek(0)
    content = "\ufeff" + buf.getvalue()  # BOM，Excel 打开中文不乱码
    return StreamingResponse(
        iter([content]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="wool-intel.csv"'},
    )
