# 변경 기록

이 프로젝트의 주요 변경을 적어요. 형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따르고, 버전은 [유의적 버전](https://semver.org/lang/ko/)을 따라요. v1.0 전까지는 저장 데이터 형식이 바뀔 수 있어요.

## [Unreleased]

### 추가

- GitHub Actions CI (타입 검사, 테스트, 빌드), 이슈·PR 템플릿, SECURITY.md, CODE_OF_CONDUCT.md
- 소개 페이지와 FAQ에 v0.1 실험 단계 표시와 추정치·전기 공사 안내 문구
- README에 실제 화면 스크린샷

### 바뀜

- 저장소를 https://github.com/thilllon/jibsa 로 옮기고, 사이트와 문서의 링크를 새 주소로 바꿈
- 개인정보 문서에 제품 이미지 주소(`imageUrl`)로 생기는 외부 요청, localStorage 사용, 저장 형식 백업 사본(`jibsa:home:backup-<버전>`) 설명 추가

## [0.1.0] - 2026-12-19

첫 공개 버전이에요.

### 추가

- 사진: 방별 사진 모으기, 사진 위 자리 표시, 가져올 때 EXIF 제거
- AI 사진 분석(선택, BYOK): 내 Anthropic API 키로 누른 사진만 분석
- 평면도 편집기(사각형·다각형 방, 문·창, 자리, cm 단위)와 3D 보기
- 자리별 후보 제품 비교와 상태 관리, 기본 카탈로그와 사용자 제품
- IoT 설계: Matter·Thread·Zigbee·Wi-Fi 구성 점검, 자동화·장면, 시뮬레이터, Home Assistant YAML 내보내기
- 견적과 공정표 초안(추정치)
- IndexedDB 자동 저장, 백업 파일 내보내기/가져오기(API 키 제외)

[Unreleased]: https://github.com/thilllon/jibsa/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/thilllon/jibsa/releases/tag/v0.1.0
