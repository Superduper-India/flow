#!/usr/bin/env python3
"""Fill Flow assignment PPTX template with project content (stdlib only)."""
from typing import List, Optional
import re
import shutil
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape

SRC = Path("/Users/seon-yeong/Downloads/플로우_박선영_과제.pptx")
OUT = Path("/Users/seon-yeong/work/flow/docs/플로우_박선영_과제.pptx")
WORK = Path("/Users/seon-yeong/work/flow/docs/_pptx_work")

# Final slide order (source slide numbers in template)
SLIDE_ORDER = [1, 4, 5, 6, 13, 21, 10, 22, 23, 30]

# rId mapping from presentation.xml.rels
SLIDE_RIDS = {
    1: "rId6", 4: "rId9", 5: "rId10", 6: "rId11", 13: "rId18",
    21: "rId26", 10: "rId15", 22: "rId27", 23: "rId28", 30: "rId35",
}

REPLACEMENTS = {
    1: {
        "presentation": "Flow PR Review Bot",
        "초보자도 빠르고 간편하게 편집하는": "AI 코드 리뷰어 & Flow 업무 자동 등록 봇",
        "비즈니스 프레젠테이션": "Gemini + MCP + Flow Open API",
    },
    4: {
        "01": "01",
        "타이틀을": "문제",
        "보여주는 간지\u00a0": "정의",
        "해당 페이지는 이후 이어질 내용의 타이틀을 적어주는": "PR 리뷰 후 버그·리팩토링 항목을",
        "페이지입니다. 본문 사이사이 들어갈 페이지이므로": "Flow 협업툴에 일일이 수동 등록하는",
        "문장은 짧고 간결하게 적어주세요.": "반복 작업 → 자동화가 목표",
    },
    5: {
        "비전 및 미션": "솔루션",
        "정의": "입력",
        "상단엔 핵심 단어를 굵게 적고 하단엔 상세 내용을 짧게 요약해 적어주세요.": "PR 리뷰 코멘트·코드 입력",
        "전달": "분석",
        "발견": "MCP",
        "개발": "등록",
        "긴 문장 대신 강렬한 단어 하나로 시선을 잡고 아래에 설명을 덧붙여 보세요.": "PLACEHOLDER_REGISTRATION",
        "한쪽으로 치우치지 않고 일정한 공간을 나눠 시각적 균형을 맞춰야 합니다.": "Gemini AI가 항목·우선순위 추출",
    },
    6: {
        "비전 구조": "아키텍처 (3-Layer)",
        "흥미": "Front-End",
        "키워드를 아래에서 위로 쌓아 올리는 흐름은 정보의 논리적 안정감을 증명하는 구조입니다.": "Next.js Dashboard — AI 채팅·PR 리뷰 UI",
        "욕구": "LLM Integration",
        "기초 단계부터 심화 단계까지 차근차근 올라가는 성장의 과정을 설명할 때 유용합니다.": "Gemini Function Calling + MCP Tool Schema",
        "행동": "MCP Server",
        "피라미드 넓은 하단에는 기초를 두고 좁은 상단에는 핵심 목표를 배치해 위계를 잡으세요.": "Express/TypeScript — Flow Open API Wrap",
        "인지": "Flow Open API",
        "키워드만으로는 부족하니 옆에 상세 설명을 덧붙여 맥락을 채우고 내용을 풍성하게 해요.": "api.flow.team — x-flow-api-key 인증",
        "비전 A": "UI",
        "비전 B": "LLM",
        "비전 C": "MCP",
    },
    13: {
        "사업 구성": "Layer 1 — MCP Server",
        "본문의 핵심 내용을 요약하거나, 여러 가지 정보들을 나열해야 할 때 활용해 보세요.": "Express + @modelcontextprotocol/sdk · Flow API 9 Tools",
        "키워드": "list_projects",
        "이 페이지는 많은 양의 정보를 시각적으로 보기 좋게 정리하는 레이아웃입니다.": "프로젝트 목록 조회",
        "개념": "create_tasks_batch",
        "텍스트의 양을 비슷하게 맞추면 정돈된 느낌을 줍니다. 질서 있게 보여주고 싶을 때 추천합니다.": "PR 리뷰 항목 일괄 업무 등록 ⭐",
        "항목": "create_task / update_*",
        "줄글로만 가득 찬 화면은 지루할 수 있으니, 내용을 단락별로 나누어 배치해 보세요.": "단일 등록 · 상태·우선순위 변경 · 댓글",
        "특징": "list_bots / posts",
        "presentation_service portfolio": "presentation_mcp tools",
    },
    21: {
        "긴 텍스트에 적합한\u00a0페이지": "Layer 2 — LLM Integration",
        "해당 페이지는 많은 분량의 텍스트를 입력할 때 쓰기 좋은 페이지입니다.": "Gemini API + Function Calling",
        "10줄 이상의 텍스트를 넣어야 할 때 이 페이지를 활용해보세요.\u00a0폰트는 000, 폰트 크기는 00pt입니다. 자간은 00, 행간은 00입니다.":
            "• @google/genai SDK로 Gemini API 연동",
        "중요한 내용이나 길게 의견을 보여주어야 할 경우 해당 페이지를 활용해보세요. 프레젠테이션은 가독성이 생명입니다.":
            "• MCP Tool Schema를 Function Calling에 연결",
        "가독성의 핵심은 얼마나 내용을 간결하게 전달하는가 입니다.":
            "• 에이전트 루프: 모델 → Tool Call → 실행 → 재전달",
        "쉽게 읽을 수 있고, 눈에 잘 띄는 것이 중요해요. 프레젠테이션의 전체적인 ":
            "• POST /api/chat · POST /api/pr-review",
        "톤앤매너와 맞는 폰트와 색상": "• 모델 fallback · 429 일일한도 에러 처리",
        " 등을 활용해주세요.": "",
        "줄 글 중 ": "",
        "강조하고 싶은 부분은 볼드체 또는 큰 사이즈로 표현": "",
        "해보세요.": "",
        "구체적인 예시나 수치 등을 활용한다면 신뢰도를 높일 수 있어요.\u00a0물론 형식이나 구성과 상관없이 텍스트를 자유롭게 입력해도 좋습니다.":
            "",
        "텍스트가 아무리 많을 지라도 보는 사람이 지루하지 않게 시각적 효과를 활용해보세요.": "",
    },
    10: {
        "사진을 설명하는 페이지": "Layer 3 — Front-End",
        "사진에 관한 핵심 설명을 입력해 주세요.": "Next.js 15 Dashboard · localhost:3000",
        "해당 페이지는 사진과 함께 설명 텍스트를 담는 페이지\u00a0입니다.\u00a0사진에 관한 자세한 설명을 적어주세요.":
            "「코드 리뷰 시연」·「PR 리뷰 → Flow 등록」·「자유 대화」 탭",
        "폰트는 000, 폰트 크기는 00pt 입니다.\u00a0설명은 2~3줄 정도 입력해주시면 됩니다.\u00a0사진과 관련한 상황은 무엇인지, 사진으로 설명하고\u00a0싶은 것이\u00a0무엇인지, 사진을 왜 넣은 것인지 등에 대해\u00a0자유롭게 설명해주세요.\u00a0":
            "사이드바: 3-Layer 아키텍처 + MCP Tool 호출 로그 · 📸 대시보드 UI 캡처 첨부 권장",
    },
    22: {
        "운영 프로세스": "시연 ① — 리뷰 대상 코드",
        "탄탄한 기초가 성공적인 결과를 만드니 프로젝트의 당위성과 필요성을 논리적으로 입증해야 합니다.":
            "의도적 이슈가 포함된 UserDashboard.tsx (시연용)",
        "착수": "메모리 누수",
        "고객의 숨겨진 니즈를 발굴하고 시장의 트렌드를 읽어내어 프로젝트의 성공 가능성을 예측해 봐요.":
            "useEffect cleanup 없음 — setInterval 미해제",
        "분석": "에러 처리",
        "경쟁 우위를 확보하기 위한 차별화 포인트와 구체적인 실행 방법론을 제시하여 승부수를 띄워요.":
            "fetch try/catch 없음 — 사용자 피드백 UI 부재",
        "설계": "성능",
        "프로젝트의 진행 방향과 성공 가능성을 명확히 제시하여 읽는 이에게 확신을 주는 것이 중요해요.":
            "대량 리스트 렌더링 — 가상화 필요",
        "구현": "AI 변환",
        "기술적 요구 사항을 충족시키기 위한 실무진의 노력과 구현된 결과물의 특징을 구체적으로 적어요.":
            "→ Gemini가 업무 항목(제목·우선순위·설명)으로 추출",
        "종료": "",
    },
    23: {
        "흐름을 보여주는 인포그래픽": "시연 ② — AI 분석 & MCP 호출",
        "왜 이 프로젝트가 시작되었는지 그리고 어떤 문제를 해결하고자 하는지 구체적으로 서술해 보세요.":
            "Gemini 추출 결과 예시",
        "계획": "항목1",
        "문제의 원인을 정확히 파악해야 올바른 해결책이 나올 수 있으니 현상을 깊이 있게 분석하세요.":
            "useEffect cleanup 추가 (high)",
        "실행": "항목2",
        "다양한 해결 방안을 모색하는 브레인스토밍을 통해 도출된 아이디어 중 핵심을 추려내야 합니다.":
            "fetch 에러 처리 (medium)",
        "점검": "항목3",
        "목표 달성을 위한 세부 전략을 수립하고 필요한 예산과 인력 그리고 일정을 확정 지어야 합니다.":
            "리스트 가상화 적용 (low)",
        "개선": "Flow 등록",
        "단계별 과정을 순서대로 보여줘 이해를 돕습니다.": "→ create_tasks_batch → Flow API POST ✓",
        "STEP 01": "Gemini",
        "STEP 02": "MCP",
        "STEP 03": "Flow",
        "STEP 04": "완료",
    },
    30: {
        "Thank You": "Workflow & 기대 효과",
        "감사합니다": "pnpm dev → localhost:3000",
        '"백 마디 말보다 잘 고른 한 장의 문장이 더 강력한 메시지를 전달한다."':
            "리뷰→업무 등록 시간 단축 · 항목 누락 방지 · 협업 효율 향상",
        "여백을 충분히 두어 시선이 오직 텍스트에만 집중되도록 하세요.":
            "TypeScript · Express · MCP SDK · Gemini · Next.js · Flow Open API",
    },
}


REPLACEMENTS_ORDERED = {
    5: [
        (6, "MCP Tool Schema → create_tasks_batch"),
        (8, "Flow Open API로 업무 자동 생성"),
    ],
}


def replace_at_indices(xml: str, index_map: dict) -> str:
    """Replace a:t text by 0-based index among all a:t nodes."""
    pattern = re.compile(r"(<a:t>)(.*?)(</a:t>)", re.DOTALL)
    matches = list(pattern.finditer(xml))
    for idx, new in sorted(index_map.items(), reverse=True):
        if idx >= len(matches):
            continue
        m = matches[idx]
        xml = xml[: m.start(2)] + escape(new) + xml[m.end(2) :]
    return xml


def replace_in_slide(xml: str, mapping: dict, ordered: Optional[List] = None) -> str:
    for old, new in mapping.items():
        if not old:
            continue
        pattern = re.compile(r"(<a:t>)" + re.escape(old) + r"(</a:t>)")
        xml = pattern.sub(lambda m: m.group(1) + escape(new) + m.group(2), xml, count=1)
    if ordered:
        if isinstance(ordered[0], tuple) and isinstance(ordered[0][0], int):
            xml = replace_at_indices(xml, dict(ordered))
        else:
            for old, new in ordered:
                pattern = re.compile(r"(<a:t>)" + re.escape(old) + r"(</a:t>)")
                xml = pattern.sub(lambda m: m.group(1) + escape(new) + m.group(2), xml, count=1)
    return xml


def build_presentation_xml() -> str:
    ids = list(range(256, 256 + len(SLIDE_ORDER)))
    entries = []
    for i, slide_num in enumerate(SLIDE_ORDER):
        rid = SLIDE_RIDS[slide_num]
        entries.append(f'<p:sldId id="{ids[i]}" r:id="{rid}"/>')
    sld_lst = "".join(entries)
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<p:presentation saveSubsetFonts="true" embedTrueTypeFonts="true" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>{sld_lst}</p:sldIdLst><p:sldSz cx="24384000" cy="13716000"/><p:notesSz cx="6858000" cy="9144000"/><p:embeddedFontLst><p:embeddedFont><p:font typeface="Pretendard Bold"/><p:bold r:id="rId36"/></p:embeddedFont><p:embeddedFont><p:font typeface="Pretendard Light"/><p:regular r:id="rId37"/></p:embeddedFont><p:embeddedFont><p:font typeface="Pretendard Medium"/><p:bold r:id="rId38"/></p:embeddedFont><p:embeddedFont><p:font typeface="Pretendard Regular"/><p:regular r:id="rId39"/></p:embeddedFont><p:embeddedFont><p:font typeface="Pretendard ExtraBold"/><p:bold r:id="rId40"/></p:embeddedFont></p:embeddedFontLst><p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:defaultTextStyle></p:presentation>'''


def build_presentation_rels() -> str:
    keep_slides = {SLIDE_RIDS[n] for n in SLIDE_ORDER}
    slide_targets = {
        "rId6": "slides/slide1.xml", "rId9": "slides/slide4.xml", "rId10": "slides/slide5.xml",
        "rId11": "slides/slide6.xml", "rId18": "slides/slide13.xml", "rId26": "slides/slide21.xml",
        "rId15": "slides/slide10.xml", "rId27": "slides/slide22.xml", "rId28": "slides/slide23.xml",
        "rId35": "slides/slide30.xml",
    }
    base = [
        ('rId1', 'slideMasters/slideMaster1.xml', 'slideMaster'),
        ('rId2', 'presProps.xml', 'presProps'),
        ('rId3', 'viewProps.xml', 'viewProps'),
        ('rId4', 'theme/theme1.xml', 'theme'),
        ('rId5', 'tableStyles.xml', 'tableStyles'),
        ('rId36', 'fonts/font1.fntdata', 'font'),
        ('rId37', 'fonts/font2.fntdata', 'font'),
        ('rId38', 'fonts/font3.fntdata', 'font'),
        ('rId39', 'fonts/font4.fntdata', 'font'),
        ('rId40', 'fonts/font5.fntdata', 'font'),
    ]
    slide_type = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide'
    rels = []
    for rid, target, kind in base:
        t = f'http://schemas.openxmlformats.org/officeDocument/2006/relationships/{kind}'
        rels.append(f'<Relationship Id="{rid}" Target="{target}" Type="{t}"/>')
    for rid in sorted(keep_slides, key=lambda x: int(x[3:])):
        rels.append(f'<Relationship Id="{rid}" Target="{slide_targets[rid]}" Type="{slide_type}"/>')
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(rels) + '</Relationships>'


def update_content_types(xml: str) -> str:
    keep = {f"/ppt/slides/slide{n}.xml" for n in SLIDE_ORDER}
    lines = []
    for line in xml.splitlines():
        if 'Override PartName="/ppt/slides/slide' in line:
            part = re.search(r'PartName="([^"]+)"', line)
            if part and part.group(1) not in keep:
                continue
        lines.append(line)
    return '\n'.join(lines)


def main():
    if WORK.exists():
        shutil.rmtree(WORK)
    WORK.mkdir(parents=True)

    with zipfile.ZipFile(SRC, "r") as zin:
        zin.extractall(WORK)

    for slide_num, mapping in REPLACEMENTS.items():
        path = WORK / "ppt" / "slides" / f"slide{slide_num}.xml"
        text = path.read_text(encoding="utf-8")
        ordered = REPLACEMENTS_ORDERED.get(slide_num)
        path.write_text(replace_in_slide(text, mapping, ordered), encoding="utf-8")

    # Remove unused slides
    keep_files = {f"slide{n}.xml" for n in SLIDE_ORDER}
    slides_dir = WORK / "ppt" / "slides"
    for f in slides_dir.glob("slide*.xml"):
        if f.name not in keep_files:
            f.unlink()
    rels_dir = slides_dir / "_rels"
    for f in rels_dir.glob("slide*.xml.rels"):
        if f.name.replace(".xml.rels", ".xml") not in keep_files:
            f.unlink()

    (WORK / "ppt" / "presentation.xml").write_text(build_presentation_xml(), encoding="utf-8")
    (WORK / "ppt" / "_rels" / "presentation.xml.rels").write_text(build_presentation_rels(), encoding="utf-8")

    ct_path = WORK / "[Content_Types].xml"
    ct_path.write_text(update_content_types(ct_path.read_text(encoding="utf-8")), encoding="utf-8")

    if OUT.exists():
        OUT.unlink()
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as zout:
        for file in sorted(WORK.rglob("*")):
            if file.is_file():
                zout.write(file, file.relative_to(WORK))

    shutil.rmtree(WORK)
    print(f"Done: {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
