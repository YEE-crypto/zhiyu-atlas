"""Check the packaged Zhihu snapshots and print their editorial inventory."""

import json
from collections import Counter
from pathlib import Path

BANNED = "在于 不下去 兄弟们 广大 基于 有些人 过剩 开始 也没有 不限于 地方 面对 体会到 惜春 北半球".split()

def main():
    root = Path(__file__).resolve().parents[1]
    backend, extension = (root / name / "samples" for name in ("bridge", "extension"))
    names = {p.name for p in backend.glob("*.json")}
    assert names == {p.name for p in extension.glob("*.json")} == {
        "29138020.json", "52123221.json", "662621311.json"
    }, "两份样本目录的文件名不符合预期"
    for name in sorted(names):
        raw = (backend / name).read_bytes()
        assert raw == (extension / name).read_bytes(), f"{name} 两处字节不一致"
        data = json.loads(raw)
        rows, scan = data["answers"], data["scan"]
        ids = {a["id"] for a in rows}
        excluded = set(data["curation"]["excludedIds"])
        assert len(ids) == len(rows) and not (ids & excluded)
        assert len(rows) == scan["retainedAnswerCount"] and len(excluded) == scan["excludedAnswerCount"]
        assert len(rows) + len(excluded) == data["scanCount"]
        groups = Counter(a["group"] for a in rows)
        caps = [a["caption"] for a in rows]
        assert 4 <= len(groups) <= 6 and min(groups.values()) >= 2
        assert len(set(caps)) == len(rows) and all(4 <= len(c) <= 8 for c in caps)
        assert all(1 <= len(a["tags"]) <= 3 and all(isinstance(t, str) and t.strip() for t in a["tags"]) for a in rows)
        assert not any(word in label for a in rows for label in [a["caption"], *a["tags"]] for word in BANNED)
        print(f"{name}  保留 {len(rows)} 条 / 采样 {data['scanCount']} 条")
        print("分组", "、".join(f"{g} {n}" for g, n in groups.items()))
        print("前十条", "、".join(caps[:10]))
    print("三份样本均已逐字节核对。")


if __name__ == "__main__":
    main()
