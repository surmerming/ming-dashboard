#!/usr/bin/env python3
"""把 data/raw/*.json 的原始情报合并、清洗、去重，生成站点使用的 services.json。

运行：python3 apps/backend/app/wool/build_dataset.py
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
AS_OF = "未知"  # 缺少核实日期的原始条目
RAW_DIR = ROOT / "data" / "raw"
OUT_FILE = ROOT / "data" / "services.json"
META_FILE = ROOT / "data" / "dataset_meta.json"
COMPANY_MAP_FILE = ROOT / "data" / "company_map.json"
COMPANIES_FILE = ROOT / "data" / "companies.json"

SOURCE_FILES = {
    "domestic_llm.json": "国内大模型与 API",
    "overseas_llm.json": "海外大模型与 API",
    "image.json": "图像与视觉",
    "media.json": "视频 / 语音 / 音乐",
    "agent.json": "Agent / 编程 / 开发平台",
}

# 细分品类 -> 页面上的五大板块
GROUP_MAP = {
    "大模型": "文本与大模型",
    "API": "文本与大模型",
    "搜索": "文本与大模型",
    "模型托管": "文本与大模型",
    "图像生成": "图像与视觉",
    "视频生成": "音视频与语音",
    "语音合成": "音视频与语音",
    "语音识别": "音视频与语音",
    "数字人": "音视频与语音",
    "音乐生成": "音视频与语音",
    "Agent": "Agent 与编程",
    "AI编程": "Agent 与编程",
    "编程": "Agent 与编程",
    "应用构建": "Agent 与编程",
    "开发平台": "平台与基础设施",
    "本地推理": "平台与基础设施",
}

GROUP_ORDER = [
    "文本与大模型",
    "图像与视觉",
    "音视频与语音",
    "Agent 与编程",
    "平台与基础设施",
]

CONFIDENCE_RANK = {"high": 3, "medium": 2, "low": 1}

FREE_TYPE_ALIAS = {
    "免费层": "永久免费",
    "免费用量": "永久免费",
    "免费试用": "免费试用",
    "开源免费": "开源自部署",
    "学生免费": "学生免费",
    "试用额度": "免费试用",
    "每日免费": "每日额度",
}

NO_FREE = {"无", "", "none", "null", "已停用"}

# 「限时」只表示该权益有明确终止窗口。重抓后的 tips 常写「活动已于 11-30 结束」，
# 这类历史说明不能被当成仍在有效的限时羊毛，否则卡片会误打 ⏳ 标签。
EXPIRED_NOTE = re.compile(
    r"(已结束|已到期|已下线|已失效|已停用|已取消|已恢复原价|勿再依赖|不再提供|已全部结束)"
)
EXPIRY_PATTERN = re.compile(
    r"(截止|有效期|限免至|仅剩|窗口极短|\d+\s*天内|\d+\s*天有效|90\s*天|30\s*天|1\s*年|12\s*个月|自领取|到期作废)"
)
DURABLE_FREE_TYPES = {"永久免费", "开源自部署", "免费模型", "每日额度", "每月额度"}


def compute_expiry(free_type: str, free_quota: str) -> bool:
    """只依据免费类型与额度描述判断是否会过期，不扫描避坑提示里的历史说明。"""
    if free_type == "无":
        return False
    if free_type == "限时活动":
        return True
    if free_type in DURABLE_FREE_TYPES:
        return False
    if EXPIRED_NOTE.search(free_quota):
        return False
    if EXPIRY_PATTERN.search(free_quota):
        return True
    return free_type == "免费试用"


def clean(value) -> str:
    if value is None:
        return ""
    return str(value).strip()


def norm_key(text: str) -> str:
    """用于去重的归一化键。"""
    return re.sub(r"[\s\-_/·（）()【】\[\]:：,，.。、]+", "", text).lower()


def stable_id(platform: str, service: str) -> str:
    raw = f"{platform}::{service}".encode("utf-8")
    return hashlib.sha1(raw).hexdigest()[:12]


def score(value) -> int:
    try:
        n = int(value)
    except (TypeError, ValueError):
        n = 3
    return max(1, min(5, n))


def normalize(item: dict, source_label: str, source_file: str) -> dict | None:
    platform = clean(item.get("platform"))
    service = clean(item.get("service"))
    if not platform or not service:
        return None

    category = clean(item.get("category")) or "其他"
    group = GROUP_MAP.get(category, "平台与基础设施")
    region = clean(item.get("region")) or "海外"
    if region not in {"国内", "海外", "开源"}:
        region = "海外"

    free_type = clean(item.get("free_type"))
    free_type = FREE_TYPE_ALIAS.get(free_type, free_type)
    free_quota = clean(item.get("free_quota"))
    paid_price = clean(item.get("paid_price"))
    if paid_price.lower() in {"null", "none", "n/a", "无", "-"}:
        paid_price = ""

    has_free = free_type not in NO_FREE and bool(free_quota) and "无免费" not in free_quota[:12]
    if free_type == "无":
        has_free = False

    tips = clean(item.get("tips"))
    is_limited = compute_expiry(free_type, free_quota)
    is_permanent = (
        free_type in DURABLE_FREE_TYPES or "永久免费" in free_quota
    ) and not is_limited

    confidence = clean(item.get("confidence")).lower()
    if confidence not in CONFIDENCE_RANK:
        confidence = "medium"

    url = clean(item.get("url"))
    if url and not url.startswith(("http://", "https://")):
        url = "https://" + url

    return {
        "id": stable_id(platform, service),
        "platform": platform,
        "service": service,
        "region": region,
        "category": category,
        "group": group,
        "free_quota": free_quota or "无公开免费额度",
        "free_type": free_type or "无",
        "has_free": has_free,
        "is_permanent": is_permanent,
        "is_limited": is_limited,
        "paid_price": paid_price or None,
        "unit": clean(item.get("unit")),
        "wool_score": score(item.get("wool_score")),
        "tips": tips,
        "url": url,
        "confidence": confidence,
        "as_of": clean(item.get("as_of")) or AS_OF,
        "source": source_label,
        "source_file": source_file,
    }


def load_company_map() -> dict:
    if not COMPANY_MAP_FILE.exists():
        return {"profiles": {}, "platform_to_company": {}}
    return json.loads(COMPANY_MAP_FILE.read_text(encoding="utf-8"))


def build_companies(services: list[dict], mapping: dict) -> tuple[list[dict], list[str]]:
    """给每条情报打公司标签，并聚合出公司维度的免费 / 付费画像。"""
    profiles = mapping.get("profiles", {})
    platform_to_company = mapping.get("platform_to_company", {})
    unmapped: list[str] = []
    buckets: dict[str, list[dict]] = {}

    for row in services:
        name = platform_to_company.get(row["platform"])
        if not name:
            name = row["platform"]  # 未登记的平台自身作为公司，绝不丢数据
            unmapped.append(row["platform"])
        row["company"] = name
        row["company_id"] = hashlib.sha1(name.encode("utf-8")).hexdigest()[:12]
        buckets.setdefault(name, []).append(row)

    companies: list[dict] = []
    for name, rows in buckets.items():
        profile = profiles.get(name, {})
        region_counts: dict[str, int] = {}
        for row in rows:
            region_counts[row["region"]] = region_counts.get(row["region"], 0) + 1
        region = profile.get("region") or max(region_counts, key=region_counts.get)
        site = profile.get("site") or next((row["url"] for row in rows if row["url"]), "")

        free = [row for row in rows if row["has_free"]]
        paid = [row for row in rows if row["paid_price"]]
        top_free = (
            sorted(free, key=lambda r: (-r["wool_score"], r["is_limited"], r["service"]))[0]
            if free
            else None
        )
        companies.append(
            {
                "id": hashlib.sha1(name.encode("utf-8")).hexdigest()[:12],
                "name": name,
                "region": region,
                "site": site,
                "aliases": profile.get("aliases", ""),
                "product_count": len(rows),
                "free_count": len(free),
                "paid_count": len(paid),
                "permanent_free_count": sum(1 for r in free if r["is_permanent"]),
                "limited_count": sum(1 for r in free if r["is_limited"]),
                "five_star_count": sum(1 for r in free if r["wool_score"] == 5),
                "best_score": max((r["wool_score"] for r in rows), default=0),
                "avg_score": round(sum(r["wool_score"] for r in rows) / len(rows), 1),
                "has_free": bool(free),
                "has_paid": bool(paid),
                "groups": sorted({r["group"] for r in rows}),
                "top_free_service": top_free["service"] if top_free else None,
                "top_free_quota": top_free["free_quota"] if top_free else None,
                "service_ids": [r["id"] for r in rows],
            }
        )

    companies.sort(key=lambda c: (-c["free_count"], -c["product_count"], c["name"]))
    return companies, sorted(set(unmapped))


def main() -> None:
    merged: dict[str, dict] = {}
    raw_counts: dict[str, int] = {}

    for filename, label in SOURCE_FILES.items():
        path = RAW_DIR / filename
        if not path.exists():
            print(f"[skip] {path} 不存在")
            continue
        rows = json.loads(path.read_text(encoding="utf-8"))
        raw_counts[filename] = len(rows)
        for item in rows:
            record = normalize(item, label, filename)
            if record is None:
                continue
            key = norm_key(record["platform"]) + "::" + norm_key(record["service"])
            old = merged.get(key)
            if old is None:
                merged[key] = record
                continue
            # 同一条情报被多路检索命中时，保留置信度更高 / 信息更完整的一条
            new_rank = (
                CONFIDENCE_RANK[record["confidence"]],
                len(record["tips"]),
                len(record["free_quota"]) + len(record["paid_price"] or ""),
            )
            old_rank = (
                CONFIDENCE_RANK[old["confidence"]],
                len(old["tips"]),
                len(old["free_quota"]) + len(old["paid_price"] or ""),
            )
            if new_rank > old_rank:
                merged[key] = record

    services = sorted(
        merged.values(),
        key=lambda r: (-r["wool_score"], r["group"], r["platform"], r["service"]),
    )
    company_map = load_company_map()
    companies, unmapped = build_companies(services, company_map)
    OUT_FILE.write_text(
        json.dumps(services, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    COMPANIES_FILE.write_text(
        json.dumps(companies, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    platforms = {r["platform"] for r in services}
    meta = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "as_of": max((r["as_of"] for r in services if r["as_of"] != AS_OF), default=AS_OF),
        "total": len(services),
        "platform_count": len(platforms),
        "company_count": len(companies),
        "company_unmapped": unmapped,
        "raw_counts": raw_counts,
        "raw_total": sum(raw_counts.values()),
        "free_count": sum(1 for r in services if r["has_free"]),
        "paid_count": sum(1 for r in services if r["paid_price"]),
        "permanent_free_count": sum(1 for r in services if r["has_free"] and r["is_permanent"]),
        "limited_count": sum(1 for r in services if r["has_free"] and r["is_limited"]),
        "groups": GROUP_ORDER,
        "categories": sorted({r["category"] for r in services}),
        "regions": ["国内", "海外", "开源"],
        "free_types": sorted({r["free_type"] for r in services}),
        "sources": list(SOURCE_FILES.values()),
    }
    META_FILE.write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(f"[ok] {OUT_FILE.relative_to(ROOT)}")
    print(
        f"  原始 {meta['raw_total']} 条 -> 去重后 {meta['total']} 条 / "
        f"{meta['platform_count']} 个平台 / {meta['company_count']} 家公司"
    )
    if unmapped:
        print(f"  [warn] 未登记公司映射的平台（已按平台名兜底）：{', '.join(unmapped)}")
    print(
        f"  免费羊毛 {meta['free_count']} | 有付费价 {meta['paid_count']} | "
        f"长期免费 {meta['permanent_free_count']} | 限时 {meta['limited_count']}"
    )
    print("  板块分布：" + ", ".join(
        f"{g}={sum(1 for r in services if r['group'] == g)}" for g in GROUP_ORDER
    ))


if __name__ == "__main__":
    main()
