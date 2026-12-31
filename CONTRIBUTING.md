# பங்களிப்பு வழிகாட்டி (Contributing)

இந்தத் தளத்தில் தமிழ்நாடு பள்ளிக் கல்வி ஆசிரியர்கள் தாங்கள் உருவாக்கிய ஊடாடும் சிம்முலேட்டர்களைச் சமர்ப்பிக்கலாம்.

## 1. யார் சமர்ப்பிக்கலாம்?
- தமிழ்நாடு பள்ளிக் கல்வி ஆசிரியர்கள் (தனியாகவோ சிறு குழுவாகவோ).
- ஒரே ஆசிரியர் பல சிம்முலேட்டர்களைச் சமர்ப்பிக்கலாம்; பரிசுக்கு ஒவ்வொரு தலைப்பிலும் சிறந்த ஒன்று கருதப்படும்.
- ஒவ்வொரு சமர்ப்பிப்பும் GitHub **Fork → Pull Request** வழியாக மட்டுமே ஏற்கப்படும்.

## 2. கோப்புறை மற்றும் கோப்புகள்
```
submissions/<topic>/<ஆசிரியர்-பெயர்>-<தலைப்பு>/
├── index.html      # சிம்முலேட்டர் (கட்டாயம்)
├── info.json       # விவரங்கள் (கட்டாயம்)
└── assets/...      # படங்கள்/CSS/JS (விருப்பம்; சிறியதாக வைக்கவும்)
```
- Folder பெயர் **ஆங்கில lowercase எழுத்துகள், எண்கள், hyphen** மட்டும்: `^[a-z0-9][a-z0-9-]{2,59}$`
  - சரி: `kala-inheritance`, `arun-normalization-3nf`
  - தவறு: `Kala_Inheritance`, `ரேவதி SQL`, இடைவெளி உள்ள பெயர்கள்
- `info.json`-ஐ root-ல் உள்ள `info.sample.json`-இலிருந்து நகலெடுத்து நிரப்பவும்.
- `index.html` ஒற்றைத் தொடக்கப் புள்ளியாக இருக்க வேண்டும்; `assets/`-ல் உள்ள கோப்புகளை relative path-ல் (`./assets/...`) இணைக்கவும்.

## 3. Offline & அளவு விதிகள்
- **வெளிப்புற CDN / font / script / API / image சார்பு கூடாது.** (Google Fonts, cdnjs, unpkg, Tailwind CDN, Chart.js CDN, external API fetch — எதுவும் வேண்டாம்.)
- Internet இல்லாமல் `index.html`-ஐ நேரடியாகத் திறந்தால் முழுமையாக இயங்க வேண்டும்.
- `index.html` அளவு **5 MB-க்குள்**; ஒரு folder மொத்தம் **15 MB-க்குள்**; ஒரு கோப்பு **8 MB-க்குள்**.
- வீடியோ/பெரிய படங்கள்/டேட்டாசெட் வேண்டாம்; சிறிய SVG/PNG மட்டும்.

## 4. `info.json` fields
| Field | கட்டாயம் | விளக்கம் |
|---|---|---|
| `title` | ஆம் | சிம்முலேட்டர் தலைப்பு |
| `subject` | பரிந்துரை | `Computer Science` |
| `topic` | ஆம் | `OOPs` / `Database` / `SQL` (repo-க்கு ஏற்ப) |
| `subtopic` | ஆம் | எ.கா. `Inheritance`, `Normalization`, `WHERE & ORDER BY` |
| `related_topics` | விருப்பம் | தொடர்புடைய subtopic-களின் array |
| `class` | ஆம் | `"12"` (அல்லது `"11"`) |
| `teacher_name` | ஆம் | ஆசிரியர் பெயர் |
| `designation` | பரிந்துரை | `PG Assistant / CS Teacher` |
| `school` | ஆம் | பள்ளியின் பெயர் |
| `district` | ஆம் | மாவட்டம் |
| `language` | ஆம் | `Tamil` / `English` / `Bilingual` |
| `offline_ready` | ஆம் | `true` / `false` |
| `original_work` | ஆம் | `true` (உங்கள் சொந்த படைப்பு) |
| `license_agreed` | ஆம் | `true` (CC BY-SA 4.0 சம்மதம்) |
| `github_username` | பரிந்துரை | உங்கள் GitHub பயனர் பெயர் |
| `credits` | பரிந்துரை | பிறர் code/படம்/AI உதவி இருந்தால் விவரம்; இல்லையென்றால் `""` |
| `summary` | ஆம் | 1–2 வாக்கிய விளக்கம் |

## 5. அசல் தன்மை, உரிமை, தனியுரிமை
- சமர்ப்பிப்பு **உங்கள் சொந்த படைப்பாக** இருக்க வேண்டும். பிறரின் code/படம்/idea பயன்படுத்தினால் `credits`-ல் கட்டாயம் குறிப்பிடவும்.
- AI உதவியுடன் உருவாக்கினால் PR விவரத்தில் குறிப்பிடவும்; இறுதிப் பொறுப்பு ஆசிரியரையே சேரும்.
- சமர்ப்பிப்பு **CC BY-SA 4.0** உரிமத்தில் வெளியிட ஒப்புக்கொள்கிறீர்கள்; தளத்தின் code **MIT License**.
- **மாணவர் தனிப்பட்ட தகவல்** (பெயர், புகைப்படம், மதிப்பெண் பட்டியல்), உங்கள் தொடர்பு எண்/மின்னஞ்சல் ஆகியவற்றை `info.json` அல்லது சிம்முலேட்டரில் வைக்க வேண்டாம். மாதிரிப் பெயர்களை மட்டும் பயன்படுத்தவும்.
- பிறரின் படைப்பை நகலெடுத்தது, வெளிப்புற CDN-ஐ மறைத்து `offline_ready: true` என்று கூறுவது, தவறான விவரங்கள் — தகுதி நீக்கம் செய்யப்படும்.

## 6. சமர்ப்பிக்கும் முறை
1. இந்த repository-ஐ **Fork** செய்யவும்.
2. உங்கள் fork-ல் `submissions/<topic>/<folder>/` உருவாக்கி `info.json`, `index.html` (மற்றும் assets) சேர்க்கவும்.
3. உள்ளூரில் சோதிக்க: `node scripts/validate-submission.mjs --all` (Node.js 18+ தேவை) அல்லது `python -m http.server 8000` → `http://localhost:8000/submissions/<topic>/<folder>/`.
4. **Commit** → **Contribute** → **Open pull request**; PR template-ஐ நிரப்பவும்.
5. GitHub Actions **Validate submission** தானாக இயங்கி, தவறு இருந்தால் PR-ல் error காட்டும். சரியானதும் ஒருங்கிணைப்பாளர் merge செய்வார்.

## 7. Merge ஆன பிறகு என்ன நடக்கும்?
- `Deploy gallery to Pages` workflow `submissions-manifest.json`-ஐ தானாக உருவாக்கி gallery-யை deploy செய்யும் (~1–2 நிமிடம்).
- உங்கள் சிம்முலேட்டர் gallery card-ஆகத் தானாகத் தோன்றும்; நேரடி URL: `https://tn-teacher-simulators.github.io/<repo>/submissions/<topic>/<folder>/`.
- மதிப்பீடு, தரவரிசை, பரிசு விதிகள்: [EVALUATION.md](EVALUATION.md).
- **Deadline:** அறிவிக்கப்பட்ட தேதிக்கு முன் **merge ஆன** PR மட்டுமே பரிசு மதிப்பீட்டுக்கு எடுத்துக்கொள்ளப்படும் (தேதி README / repository Announcement-ல் பார்க்கவும்).
