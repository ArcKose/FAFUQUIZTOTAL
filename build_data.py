# -*- coding: utf-8 -*-
"""把 bank 目录下的题库 JSON 汇总成 data.js（多科目版）。

用法：python build_data.py
"""
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BANK = os.path.join(HERE, "bank")
OUT = os.path.join(HERE, "data.js")

TYPE_META = {
    "choice": ("c", "单项选择题", 2),
    "multi": ("m", "多项选择题", 2),
    "judge": ("j", "判断题", 1),
    "fill": ("f", "填空题", 2),
    "essay": ("e", "简答与论述", 10),
}
TYPE_ORDER = ["choice", "multi", "judge", "fill", "essay"]
CN_NUM = "一二三四五六七八九十"
SHORT_TYPE = {"choice": "单选", "multi": "多选", "judge": "判断", "fill": "填空", "essay": "简答"}


def module_files(rel_dir, files):
    out = []
    for name in files:
        p = os.path.join(BANK, rel_dir, name) if rel_dir else os.path.join(BANK, name)
        if not os.path.exists(p):
            print("  ! 缺少题库文件：%s" % p)
            continue
        out.append(p)
    return out


# 科目定义：每个科目包含若干模块；模块 = (mid, 标题, 章节说明, 题号前缀, [题库文件])
SUBJECTS = [
    {
        "id": "biochem",
        "title": "生物化学",
        "short": "生化",
        "desc": "蛋白质、核酸、酶、糖/脂/氨基酸代谢与生物氧化",
        "section_order": ["choice", "judge", "fill", "essay"],
        "modules": [
            ("protein", "蛋白质化学", "氨基酸与蛋白质的结构、性质与功能", "bp", ["protein.json", "protein_add.json"]),
            ("nucleic", "核酸化学", "核苷酸、DNA/RNA 结构与核酸性质", "bn", ["nucleic.json", "nucleic_add.json"]),
            ("enzyme", "酶化学", "酶的结构、催化机制与酶促反应动力学", "be", ["enzyme.json", "enzyme_add.json"]),
            ("sugar", "糖代谢", "糖酵解、三羧酸循环、糖异生与磷酸戊糖途径", "bs", ["sugar.json", "sugar_add.json"]),
            ("amino", "氨基酸代谢", "氨基酸脱氨基、尿素循环与一碳单位", "ba", ["amino.json"]),
            ("bioox", "生物氧化", "呼吸链、氧化磷酸化与能量代谢", "bo", ["bioox.json"]),
            ("lipid", "脂类代谢", "脂肪酸氧化、脂类合成与胆固醇代谢", "bl", ["lipid.json"]),
            ("exercise", "FAFU 老师发布练习题", "课程配套练习与综合训练", "ex", ["ex_c1.json", "ex_c2.json", "ex_jf.json", "ex_n.json", "ex_w.json"]),
        ],
    },
    {
        "id": "xigai",
        "title": "习概",
        "short": "习概",
        "desc": "习近平新时代中国特色社会主义思想概论",
        "note": "",
        "section_order": ["choice", "multi", "fill", "judge", "essay"],
        "modules": [
            ("xg-intro", "导论", "章节练习 · 34 题", "xgd", ["xg_intro.json"]),
            ("xg1", "第一章", "章节练习 · 21 题", "xg1", ["xg1.json"]),
            ("xg2", "第二章", "章节练习 · 29 题", "xg2", ["xg2.json"]),
            ("xg4", "第四章", "章节练习 · 30 题", "xg4", ["xg4.json"]),
            ("xg5", "第五章", "章节练习 · 29 题", "xg5", ["xg5.json"]),
            ("xg6", "第六章", "章节练习 · 38 题", "xg6", ["xg6.json"]),
            ("xg7", "第七章", "章节练习 · 33 题", "xg7", ["xg7.json"]),
            ("xg10", "第十章", "章节练习 · 37 题", "xg10", ["xg10.json"]),
            ("xg12", "第十二章", "章节练习 · 37 题", "xg12", ["xg12.json"]),
            ("xg16", "第十六章", "章节练习 · 15 题", "xg16", ["xg16.json"]),
            ("xg-essay", "大题背诵", "22 道分点大题 · 直接给参考答案", "xgda", ["xg_essay.json"]),
        ],
    },
    {
        "id": "maogai",
        "title": "毛概",
        "short": "毛概",
        "desc": "毛泽东思想和中国特色社会主义理论体系概论",
        "note": "",
        "section_order": ["choice", "multi", "fill", "judge", "essay"],
        "modules": [
            ("mg1", "第一章 · 马克思主义中国化的历史进程和理论成果", "章节练习 · 22 题", "mg1", ["mg1.json"]),
            ("mg2", "第二章 · 马克思主义中国化理论成果的精髓", "章节练习 · 22 题", "mg2", ["mg2.json"]),
            ("mg3", "第三章 · 新民主主义革命理论", "章节练习 · 22 题", "mg3", ["mg3.json"]),
            ("mg4", "第四章 · 社会主义改造理论", "章节练习 · 22 题", "mg4", ["mg4.json"]),
            ("mg5", "第五章 · 社会主义的本质和根本任务", "章节练习 · 22 题", "mg5", ["mg5.json"]),
            ("mg6", "第六章 · 社会主义初级阶段理论", "章节练习 · 22 题", "mg6", ["mg6.json"]),
            ("mg7", "第七章 · 社会主义改革和对外开放", "章节练习 · 22 题", "mg7", ["mg7.json"]),
            ("mg8", "第八章 · 建设中国特色社会主义经济", "章节练习 · 22 题", "mg8", ["mg8.json"]),
            ("mg9", "第九章 · 建设中国特色社会主义政治", "章节练习 · 22 题", "mg9", ["mg9.json"]),
            ("mg10", "第十章 · 建设中国特色社会主义文化", "章节练习 · 21 题", "mg10", ["mg10.json"]),
            ("mg11", "第十一章 · 构建社会主义和谐社会", "章节练习 · 21 题", "mg11", ["mg11.json"]),
            ("mg12", "第十二章 · 祖国完全统一的构想", "章节练习 · 20 题", "mg12", ["mg12.json"]),
            ("mg13", "第十三章 · 国际战略与外交政策", "章节练习 · 20 题", "mg13", ["mg13.json"]),
            ("mg14", "第十四章 · 中国特色社会主义事业的依靠力量", "章节练习 · 20 题", "mg14", ["mg14.json"]),
            ("mg15", "第十五章 · 中国特色社会主义事业的领导核心", "章节练习 · 20 题", "mg15", ["mg15.json"]),
            ("mg-essay", "大题背诵", "42 道分点大题 · 直接给参考答案", "mgda", ["mg_essay.json"]),
        ],
    },
    {
        "id": "physics",
        "title": "大学物理C",
        "short": "大物",
        "desc": "大学物理 C · 学习通作业计算题",
        "note": "题目来源于学习通老师发布作业",
        "section_order": ["essay"],
        "section_titles": {"essay": "计算题"},
        "type_labels": {"essay": "计算题"},
        "modules": [
            ("ph1", "第一章 · 质点运动学", "3 道计算题 · 学习通作业", "ph1", ["ph1.json"]),
            ("ph2", "第二章 · 质点动力学（一）", "3 道计算题 · 学习通作业", "ph2", ["ph2.json"]),
            ("ph3", "第三章 · 质点动力学（二）", "2 道计算题 · 学习通作业", "ph3", ["ph3.json"]),
            ("ph4", "第四章 · 机械振动", "3 道计算题 · 学习通作业", "ph4", ["ph4.json"]),
            ("ph5", "第五章 · 机械波", "4 道计算题 · 学习通作业", "ph5", ["ph5.json"]),
            ("ph6", "第六章 · 波动光学（一）", "3 道计算题 · 学习通作业", "ph6", ["ph6.json"]),
            ("ph7", "第七章 · 波动光学（二）", "3 道计算题 · 学习通作业", "ph7", ["ph7.json"]),
            ("ph8", "第八章 · 静电场（一）", "4 道计算题 · 学习通作业", "ph8", ["ph8.json"]),
            ("ph9", "第九章 · 静电场（二）电势", "3 道计算题 · 学习通作业", "ph9", ["ph9.json"]),
            ("ph10", "第十章 · 恒定磁场", "3 道计算题 · 学习通作业", "ph10", ["ph10.json"]),
        ],
    },
    {
        "id": "prog",
        "title": "编程类",
        "short": "编程",
        "desc": "数据结构/py/比赛题等",
        "note": "数据结构/py/比赛题等",
        "external": "https://example.com/",  # TODO: 改成你自己的编程刷题站链接
        "modules": [],
    },
]


def build_subject(sub):
    modules = []
    all_qs = []
    global_no = 0
    order = sub.get("section_order", TYPE_ORDER)
    section_titles = sub.get("section_titles", {})
    type_labels = sub.get("type_labels", {})
    for mid, title, chapters, prefix, files in sub["modules"]:
        seen_stems = set()
        for path in module_files("" if sub["id"] == "biochem" else sub["id"], files):
            with open(path, encoding="utf-8") as f:
                raw = json.load(f)
            if isinstance(raw, dict):
                raw = raw.get("items", [])
            for item in raw:
                t = item.get("t")
                if t == "single":
                    t = "choice"
                if t not in TYPE_META:
                    continue
                stem_key = (t, re.sub(r"\s+", "", item.get("q", "")))
                if stem_key in seen_stems:
                    print("  - 跳过重复题干：%s" % item.get("q", "")[:40])
                    continue
                seen_stems.add(stem_key)
                q = {
                    "kind": t,
                    "section": mid,
                    "group": os.path.splitext(os.path.basename(path))[0],
                    "no": None,
                    "name": "",
                    "score": item.get("s", TYPE_META[t][2]),
                    "question": item.get("q", ""),
                    "options": [],
                    "answer": "",
                    "accepts": item.get("acc", []),
                    "code": "",
                    "tags": [title] + [x for x in item.get("tags", []) if x],
                    "type": type_labels.get(t, SHORT_TYPE[t]),
                }
                if t in ("choice", "multi"):
                    opts = item.get("o", [])
                    for i, text in enumerate(opts):
                        q["options"].append({"k": chr(65 + i), "t": text})
                    q["answer"] = item.get("a", "")
                elif t == "judge":
                    q["options"] = [{"k": "A", "t": "正确"}, {"k": "B", "t": "错误"}]
                    q["answer"] = "A" if item.get("a") else "B"
                elif t == "fill":
                    q["answer"] = item.get("a", "")
                    if not q["accepts"]:
                        q["accepts"] = [q["answer"]]
                else:
                    q["answer"] = item.get("a", "")
                all_qs.append(q)

        # 按题型分节
        sections = []
        for idx, t in enumerate(order):
            qs = [q for q in all_qs if q["section"] == mid and q["kind"] == t]
            if not qs:
                continue
            # 大题顺序打乱，但固定种子保证每次构建结果稳定
            if t == "essay":
                random.Random("%s:%s:essay-order" % (sub["id"], mid)).shuffle(qs)
            letter = TYPE_META[t][0]
            seq = 0
            for q in qs:
                seq += 1
                global_no += 1
                q["no"] = global_no
                q["name"] = "%s-%s%d" % (prefix, letter, seq)
                q["id"] = q["name"]
            sections.append({
                "id": mid + "-" + t,
                "title": CN_NUM[idx] + "、" + section_titles.get(t, TYPE_META[t][1]),
                "groups": [{
                    "id": mid + "-" + t + "-g",
                    "title": "共 %d 题" % len(qs),
                    "items": [q["id"] for q in qs],
                }],
            })
        modules.append({
            "id": mid,
            "title": title,
            "sub": chapters,
            "sections": sections,
            "count": sum(len(s["groups"][0]["items"]) for s in sections),
        })
    return {
        "id": sub["id"],
        "title": sub["title"],
        "short": sub["short"],
        "desc": sub["desc"],
        "note": sub.get("note", ""),
        "external": sub.get("external", ""),
        "modules": modules,
        "questions": {q["id"]: q for q in all_qs},
        "total": len(all_qs),
    }


def main():
    subjects = []
    seen = {}
    for sub in SUBJECTS:
        data = build_subject(sub)
        # 跨科目 id 去重检查
        for qid in data["questions"]:
            if qid in seen:
                print("  ! 题号重复：%s（%s 与 %s）" % (qid, seen[qid], sub["id"]))
            seen[qid] = sub["id"]
        data["dir"] = sub["id"]
        subjects.append(data)
        print("%s：%d 题，%d 模块" % (data["title"], data["total"], len(data["modules"])))

    payload = {"v": 2, "subjects": subjects, "total": sum(s["total"] for s in subjects)}
    js = "window.QUIZ = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(js)
    print("已生成 %s（%d 字节，共 %d 题）" % (OUT, len(js.encode("utf-8")), payload["total"]))


if __name__ == "__main__":
    sys.exit(main())
