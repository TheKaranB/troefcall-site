#!/usr/bin/env python3
"""Builds the Troefcall website into docs/ (served by GitHub Pages).

    python3 build.py

Everything a person may want to change sits at the top: the domain, the
support email, whether the apps are live in the stores, and the screenshots.
The privacy policy and terms are read from the app repo (../troefcall/docs/privacy-policy.md, terms-of-use.md)
so the site and the store version never drift apart.
"""

import html
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).parent
OUT = ROOT / "docs"
APP_REPO = ROOT.parent / "troefcall"

# ── Settings ────────────────────────────────────────────────────────────────
DOMAIN = ""  # e.g. "troefcall.nl"; empty = served from GitHub Pages' own address
SUPPORT_EMAIL = ""  # e.g. "support@troefcall.nl"; empty = point to the in-app Help
# Who offers Troefcall (privacy policy, terms, footer). Required before launch
# (GDPR art. 13, Digital Services Act, e-commerce rules). Same values as
# ../troefcall/lib/legal/legal_info.dart.
OWNER_NAME = ""     # person or business name
OWNER_ADDRESS = ""  # postal address (a business address is fine)
OWNER_KVK = ""      # Chamber of Commerce number, if registered
STORES_LIVE = False  # True once the app is public in both stores
PLAY_URL = "https://play.google.com/store/apps/details?id=com.troefcall.app"
APPSTORE_URL = "https://apps.apple.com/app/id6844076525"
YEAR = 2026
# Screenshots in src/shots/<lang>/NN_name.png are shown on the home page.

# ── Text ────────────────────────────────────────────────────────────────────
T = {
    "nl": {
        "lang_name": "Nederlands",
        "title": "Troefcall – het Surinaamse troefspel voor de hele familie",
        "desc": "Speel Troefcall, het Surinaamse kaartspel, tegen de computer, samen op één telefoon of online met familie. Gratis, zonder reclame, voor Android en iPhone.",
        "nav_play": "Zo speel je",
        "nav_features": "Wat zit erin",
        "nav_family": "Voor de familie",
        "nav_faq": "Vragen",
        "kicker": "Gratis kaartspel · Android en iPhone",
        "h1": "Het Surinaamse troefspel, voor de hele familie.",
        "lead": "Troefcall ligt op elke Surinaamse verjaardag op tafel. Nu speel je het ook op je telefoon: tegen de computer, samen op één telefoon, of online met de familie, waar ze ook wonen.",
        "no_ads": "Geen reclame",
        "soon": "Binnenkort",
        "get_on": "Download in de",
        "get_on_play": "Ontdek het op",
        "play_h": "Zo speel je Troefcall",
        "play_sub": "Uitgelegd in een minuut. In de app speel je je eerste potje samen met Troefje.",
        "steps": [
            ("Vier spelers, twee teams", "Jij en je maat tegenover elkaar. Iedereen krijgt dertien kaarten."),
            ("Troef roepen", "De troefroeper kiest troef na vijf kaarten. Kleur bekennen is verplicht."),
            ("Kap of Baunie", "Haal je de eerste zeven slagen? Stop voor Kap, of ga door voor Baunie en alle dertien."),
        ],
        "features_h": "Speel zoals jij wilt",
        "features": [
            ("🤖", "Tegen de computer", "Drie niveaus. De moeilijkste is echt sterk, ook voor ooms die alles weten."),
            ("📱", "Samen op één telefoon", "Geef de telefoon door aan wie aan de beurt is. Niemand ziet andermans kaarten."),
            ("🌍", "Online met familie", "Maak een tafel, deel de code of QR-code. Ver weg? Speel op je eigen tempo."),
            ("📺", "De tafel op de tv", "Zet een tablet of tv midden in de kamer; iedereen speelt met zijn eigen telefoon."),
            ("🃏", "Scorebord voor echte kaarten", "Speel je met een echt spel? De app houdt de punten bij en weet wie moet delen."),
            ("🏆", "Weekcompetitie en toernooi", "Elke dag een puzzel, elk weekend een toernooi, en wie wordt de familiekampioen?"),
        ],
        "shots_h": "Zo ziet het eruit",
        "family_h": "Gemaakt voor de hele familie",
        "family_sub": "Van kleinkind tot oma: iedereen kan meedoen, en ouders hoeven zich geen zorgen te maken.",
        "family": [
            ("Geen reclame", "Geen filmpjes, geen banners, niets dat je spel onderbreekt."),
            ("Geen chat met vreemden", "Aan tafel stuur je kant-en-klare reacties en emoji. Berichten en spraakchat zijn er alleen met familie en vrienden. Blokkeren en melden kan altijd."),
            ("Kinderstand", "Zonder vreemden en zonder de winkel met echt geld."),
            ("Opa & Oma-stand", "Grotere kaarten en letters, en een rustiger tempo."),
            ("Aankopen met een rekensom", "Wie iets wil kopen, krijgt eerst een som voor ouders."),
            ("Speelt ook offline", "Tegen de computer heb je geen internet nodig."),
        ],
        "faq_h": "Veelgestelde vragen",
        "faq": [
            ("Is Troefcall gratis?", "Ja. Je kunt alles spelen zonder te betalen. Wie wil, koopt munten voor extra kleding en kaartruggen, of Troefcall Plus. Er is geen reclame."),
            ("Hoe speel ik online met familie?", "Kies \"Online met familie\", maak een kamer en deel de code of de QR-code. Lege plekken speelt de computer. Familie ver weg? Kies \"Spelen op eigen tempo\": iedereen speelt wanneer het uitkomt."),
            ("Heb ik een account nodig?", "Zonder account speel je gewoon tegen de computer of samen op één telefoon. Met een account speel je online, bewaar je je voortgang op al je toestellen en doe je mee met families, toernooien en de competitie."),
            ("In welke talen is de app?", "Nederlands en Engels. De app volgt de taal van je telefoon; je kunt het wisselen in Instellingen."),
            ("Mijn aankoop staat er niet bij", "Ga naar de Winkel en tik op \"Aankopen herstellen\", met hetzelfde account als waarmee je kocht. Lukt het niet? Neem contact met ons op."),
            ("Hoe verwijder ik mijn account?", "In de app: Instellingen > Mijn account > Account verwijderen. Al je gegevens worden dan gewist."),
        ],
        "cta_h": "Klaar voor een potje?",
        "cta_sub": "Gratis voor Android en iPhone. In het Nederlands en Engels.",
        "footer_tag": "Het Surinaamse troefspel voor de hele familie.",
        "privacy": "Privacy",
        "support": "Hulp en contact",
        "delete": "Account verwijderen",
        "privacy_title": "Privacybeleid",
        "terms": "Voorwaarden",
        "terms_title": "Gebruiksvoorwaarden",
        "pending": "(volgt)",
        "support_title": "Hulp en contact",
        "support_lead": "Vraag, probleem of idee? We lezen alles.",
        "contact_h": "Contact",
        "contact_app": "In de app: tik op het startscherm op Hulp > Stuur ons een bericht. Je bericht komt direct bij ons binnen.",
        "contact_mail": "Liever mailen?",
        "delete_title": "Account verwijderen",
        "delete_lead": "Je kunt je Troefcall-account en alles wat erbij hoort op elk moment laten verwijderen.",
        "delete_app_h": "Zelf in de app (direct)",
        "delete_app_steps": [
            "Open Troefcall en ga naar Instellingen.",
            "Tik op \"Mijn account (uitloggen, verwijderen)\".",
            "Tik op \"Account verwijderen\" en bevestig.",
        ],
        "delete_mail_h": "Geen toegang meer tot de app?",
        "delete_mail": "Stuur ons een bericht vanaf het e-mailadres van je account, met als onderwerp \"Account verwijderen\". We verwijderen je account binnen 30 dagen en laten het je weten.",
        "delete_what_h": "Wat wordt er verwijderd",
        "delete_what": "Je account, e-mailadres, naam, avatar, vrienden, families, ranglijstscores, munten, voortgang, online potjes, pushadres en meldingen die je maakte. Ook je gegevens bij RevenueCat (aankoopbewijzen) worden gewist; de App Store en Google Play bewaren hun eigen aankoopgegevens. Gebruiksgegevens zijn niet aan je account gekoppeld en worden na maximaal 12 maanden gewist. Spelers die je meldde, zien nooit wie hen meldde.",
        "back_home": "Terug naar de startpagina",
        "notfound": "Deze pagina bestaat niet (meer).",
        "updated": "Laatst bijgewerkt",
    },
    "en": {
        "lang_name": "English",
        "title": "Troefcall – the Surinamese trump card game for the whole family",
        "desc": "Play Troefcall, the Surinamese card game, against the computer, together on one phone or online with family. Free, no ads, for Android and iPhone.",
        "nav_play": "How to play",
        "nav_features": "What's inside",
        "nav_family": "For families",
        "nav_faq": "Questions",
        "kicker": "Free card game · Android and iPhone",
        "h1": "The Surinamese trump game, for the whole family.",
        "lead": "Troefcall is on the table at every Surinamese birthday party. Now you can play it on your phone too: against the computer, together on one phone, or online with family, wherever they live.",
        "no_ads": "No ads",
        "soon": "Coming soon",
        "get_on": "Download on the",
        "get_on_play": "Get it on",
        "play_h": "How to play Troefcall",
        "play_sub": "Explained in a minute. In the app you play your first game together with Troefje.",
        "steps": [
            ("Four players, two teams", "You and your partner sit across from each other. Everyone gets thirteen cards."),
            ("Call trump", "The trump caller picks trump after five cards. You must follow suit."),
            ("Kap or Baunie", "Win the first seven tricks? Stop for Kap, or go on for Baunie and all thirteen."),
        ],
        "features_h": "Play the way you like",
        "features": [
            ("🤖", "Against the computer", "Three levels. The hardest is truly strong, even for uncles who know it all."),
            ("📱", "Together on one phone", "Pass the phone to whoever's turn it is. Nobody sees anyone else's cards."),
            ("🌍", "Online with family", "Make a table, share the code or QR code. Far away? Play at your own pace."),
            ("📺", "The table on the TV", "Put a tablet or TV in the middle of the room; everyone plays on their own phone."),
            ("🃏", "Scoreboard for real cards", "Playing with a real deck? The app keeps score and knows who deals next."),
            ("🏆", "Weekly league and tournament", "A puzzle every day, a tournament every weekend, and who becomes family champion?"),
        ],
        "shots_h": "Take a look",
        "family_h": "Made for the whole family",
        "family_sub": "From grandchild to grandma: everyone can join in, and parents don't have to worry.",
        "family": [
            ("No ads", "No videos, no banners, nothing that interrupts your game."),
            ("No chat with strangers", "At the table you send ready-made reactions and emoji. Messages and voice chat are only for family and friends. Block and report at any time."),
            ("Kids mode", "No strangers and no real-money shop."),
            ("Grandparent mode", "Bigger cards and text, and a calmer pace."),
            ("Purchases behind a sum", "Buying anything first asks a sum for parents."),
            ("Plays offline too", "No internet needed against the computer."),
        ],
        "faq_h": "Common questions",
        "faq": [
            ("Is Troefcall free?", "Yes. You can play everything without paying. If you like, you can buy coins for extra outfits and card backs, or Troefcall Plus. There are no ads."),
            ("How do I play online with family?", "Choose \"Online with family\", make a room and share the code or QR code. The computer fills empty seats. Family far away? Choose \"Play at your own pace\": everyone plays when it suits them."),
            ("Do I need an account?", "Without an account you can play the computer or together on one phone. With one you play online, keep your progress on all your devices, and join families, tournaments and ranked play."),
            ("Which languages?", "Dutch and English. The app follows your phone's language; you can switch in Settings."),
            ("My purchase doesn't show", "Go to the Shop and tap \"Restore purchases\", signed in with the same account you bought with. Still missing? Get in touch."),
            ("How do I delete my account?", "In the app: Settings > My account > Delete account. All your data is then removed."),
        ],
        "cta_h": "Ready for a game?",
        "cta_sub": "Free for Android and iPhone. In Dutch and English.",
        "footer_tag": "The Surinamese trump card game for the whole family.",
        "privacy": "Privacy",
        "support": "Help and contact",
        "delete": "Delete account",
        "privacy_title": "Privacy policy",
        "terms": "Terms",
        "terms_title": "Terms of use",
        "pending": "(to follow)",
        "support_title": "Help and contact",
        "support_lead": "A question, a problem or an idea? We read everything.",
        "contact_h": "Contact",
        "contact_app": "In the app: on the home screen tap Help > Send us a message. Your message reaches us straight away.",
        "contact_mail": "Prefer email?",
        "delete_title": "Delete your account",
        "delete_lead": "You can have your Troefcall account and everything with it deleted at any time.",
        "delete_app_h": "Yourself in the app (immediately)",
        "delete_app_steps": [
            "Open Troefcall and go to Settings.",
            "Tap \"My account (sign out, delete)\".",
            "Tap \"Delete account\" and confirm.",
        ],
        "delete_mail_h": "Can't open the app any more?",
        "delete_mail": "Send us a message from your account's email address with the subject \"Delete account\". We delete your account within 30 days and let you know.",
        "delete_what_h": "What is deleted",
        "delete_what": "Your account, email address, name, avatar, friends, families, ranking scores, coins, progress, online games, push address and reports you made. Your data at RevenueCat (purchase receipts) is deleted too; the App Store and Google Play keep their own purchase records. Usage data is not linked to your account and is deleted after at most 12 months. Players you reported never see who reported them.",
        "back_home": "Back to the home page",
        "notfound": "This page doesn't exist (any more).",
        "updated": "Last updated",
    },
}

# Paths per language. Dutch is the main language at the root.
PATHS = {
    "nl": {"home": "/", "privacy": "/privacy/", "terms": "/voorwaarden/", "support": "/hulp/", "delete": "/account-verwijderen/", "open": "/open/"},
    "en": {"home": "/en/", "privacy": "/en/privacy/", "terms": "/en/terms/", "support": "/en/support/", "delete": "/en/delete-account/", "open": "/en/open/"},
}


def esc(s):
    return html.escape(s, quote=True)


def base_url():
    return f"https://{DOMAIN}" if DOMAIN else "https://thekaranb.github.io/troefcall-site"


def href(path):
    """Links work both on a custom domain and on GitHub Pages' /troefcall-site/."""
    prefix = "" if DOMAIN else "/troefcall-site"
    return prefix + path


# ── Pieces ──────────────────────────────────────────────────────────────────
APPLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.5 2-3.7 2.1-3.8-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.3.8 1.4 0 2.3-1.2 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.8-1.1-2.8-4.1zM13.9 4.3c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z"/></svg>'
PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#34A853" d="M3.6 1.8 13.4 11.6 3.6 21.4c-.4-.2-.6-.6-.6-1.1V2.9c0-.5.2-.9.6-1.1z"/><path fill="#FBBC04" d="m16.8 8.2-3.4 3.4 3.4 3.4 3.9-2.2c1.1-.6 1.1-1.8 0-2.4z"/><path fill="#EA4335" d="M3.6 21.4c.3.2.8.2 1.3-.1l11.9-6.3-3.4-3.4z"/><path fill="#4285F4" d="M4.9 1.9c-.5-.3-1-.3-1.3-.1l9.8 9.8 3.4-3.4z"/></svg>'


def store_buttons(t, center=False):
    def btn(url, svg, small, big):
        inner = f'{svg}<span><small>{esc(small)}</small><b>{esc(big)}</b></span>'
        if STORES_LIVE:
            return f'<a class="store" href="{url}" rel="noopener">{inner}</a>'
        return f'<span class="store soon" aria-disabled="true">{inner}</span>'

    small_a = t["get_on"] if STORES_LIVE else t["soon"]
    small_p = t["get_on_play"] if STORES_LIVE else t["soon"]
    cls = "stores center" if center else "stores"
    return (f'<div class="{cls}">'
            + btn(APPSTORE_URL, APPLE_SVG, small_a, "App Store")
            + btn(PLAY_URL, PLAY_SVG, small_p, "Google Play")
            + "</div>")


def page(lang, key, title, desc, body, main_class=""):
    t = T[lang]
    other = "en" if lang == "nl" else "nl"
    alt = "\n".join(
        f'<link rel="alternate" hreflang="{l}" href="{base_url()}{PATHS[l][key]}">' for l in ("nl", "en"))
    nav = ""
    if key == "home":
        nav = (f'<a href="#spelen">{esc(t["nav_play"])}</a><a href="#functies">{esc(t["nav_features"])}</a>'
               f'<a href="#familie">{esc(t["nav_family"])}</a><a href="#vragen">{esc(t["nav_faq"])}</a>')
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="theme-color" content="#1F7A3A">
<link rel="canonical" href="{base_url()}{PATHS[lang][key]}">
{alt}
<meta property="og:type" content="website">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{base_url()}/assets/og-{lang}.png">
<meta property="og:url" content="{base_url()}{PATHS[lang][key]}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="{href('/assets/favicon-32.png')}">
<link rel="apple-touch-icon" href="{href('/assets/apple-touch-icon.png')}">
<link rel="preload" href="{href('/assets/nunito.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{href('/assets/site.css')}">
</head>
<body>
<header class="top">
  <div class="wrap bar">
    <a class="brand" href="{href(PATHS[lang]['home'])}"><img src="{href('/assets/favicon-32.png')}" width="32" height="32" alt=""><span>Troefcall</span></a>
    <nav class="links">{nav}</nav>
    <a class="lang" href="{href(PATHS[other][key])}" hreflang="{other}" lang="{other}">{'EN' if other == 'en' else 'NL'}</a>
  </div>
</header>
<main class="{main_class}">
{body}
</main>
<footer class="foot">
  <div class="stripes" aria-hidden="true"></div>
  <div class="wrap foot-in">
    <div>
      <p class="foot-brand">Troefcall</p>
      <p>{esc(t['footer_tag'])}</p>
    </div>
    <nav>
      <a href="{href(PATHS[lang]['privacy'])}">{esc(t['privacy'])}</a>
      <a href="{href(PATHS[lang]['terms'])}">{esc(t['terms'])}</a>
      <a href="{href(PATHS[lang]['support'])}">{esc(t['support'])}</a>
      <a href="{href(PATHS[lang]['delete'])}">{esc(t['delete'])}</a>
      <a href="{href(PATHS[other][key])}" hreflang="{other}">{esc(T[other]['lang_name'])}</a>
    </nav>
  </div>
  <p class="wrap copy">© {YEAR} Troefcall{owner_line()}</p>
</footer>
</body>
</html>
"""


def shots(lang):
    folder = ROOT / "src" / "shots" / lang
    files = sorted(folder.glob("*.png")) + sorted(folder.glob("*.webp")) if folder.exists() else []
    if not files:
        return ""
    imgs = "\n".join(
        f'<img src="{href(f"/assets/shots/{lang}/{f.name}")}" alt="" loading="lazy" width="390" height="847">'
        for f in files)
    return f"""<section class="band" id="beelden">
  <div class="wrap"><h2>{esc(T[lang]['shots_h'])}</h2></div>
  <div class="shots">{imgs}</div>
</section>"""


def home(lang):
    t = T[lang]
    steps = "\n".join(
        f'<li><span class="num">{i}</span><h3>{esc(h)}</h3><p>{esc(p)}</p></li>'
        for i, (h, p) in enumerate(t["steps"], 1))
    feats = "\n".join(
        f'<li class="card"><span class="emoji" aria-hidden="true">{e}</span><h3>{esc(h)}</h3><p>{esc(p)}</p></li>'
        for e, h, p in t["features"])
    fam = "\n".join(f'<li><h3>{esc(h)}</h3><p>{esc(p)}</p></li>' for h, p in t["family"])
    faq = "\n".join(
        f'<details class="card"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in t["faq"])
    body = f"""
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-text">
      <p class="kicker">{esc(t['kicker'])}</p>
      <h1>{esc(t['h1'])}</h1>
      <p class="lead">{esc(t['lead'])}</p>
      {store_buttons(t)}
      <p class="badge">✓ {esc(t['no_ads'])}</p>
    </div>
    <div class="hero-art">
      <div class="sun" aria-hidden="true"></div>
      <img class="troefje" src="{href('/assets/troefje.webp')}" width="456" height="570" alt="Troefje">
      <span class="suit s1" aria-hidden="true">♠</span><span class="suit s2" aria-hidden="true">♥</span>
      <span class="suit s3" aria-hidden="true">♣</span><span class="suit s4" aria-hidden="true">♦</span>
    </div>
  </div>
  <div class="stripes" aria-hidden="true"></div>
</section>

<section id="spelen" class="wrap section">
  <h2>{esc(t['play_h'])}</h2>
  <p class="sub">{esc(t['play_sub'])}</p>
  <ol class="steps">{steps}</ol>
</section>

<section id="functies" class="wrap section">
  <h2>{esc(t['features_h'])}</h2>
  <ul class="grid">{feats}</ul>
</section>

{shots(lang)}

<section id="familie" class="family">
  <div class="wrap section">
    <h2>{esc(t['family_h'])}</h2>
    <p class="sub">{esc(t['family_sub'])}</p>
    <ul class="checks">{fam}</ul>
  </div>
</section>

<section id="vragen" class="wrap section narrow">
  <h2>{esc(t['faq_h'])}</h2>
  <div class="faq">{faq}</div>
</section>

<section class="cta">
  <div class="wrap">
    <h2>{esc(t['cta_h'])}</h2>
    <p>{esc(t['cta_sub'])}</p>
    {store_buttons(t, center=True)}
  </div>
</section>
"""
    return page(lang, "home", t["title"], t["desc"], body)


def contact_html(lang):
    t = T[lang]
    parts = [f"<p>{esc(t['contact_app'])}</p>"]
    if SUPPORT_EMAIL:
        parts.append(f'<p>{esc(t["contact_mail"])} <a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a></p>')
    return "\n".join(parts)


def owner_line():
    """ · name · address · KvK, as far as filled in."""
    bits = [esc(b) for b in (OWNER_NAME, OWNER_ADDRESS, f"KvK {OWNER_KVK}" if OWNER_KVK else "") if b]
    return "".join(f" · {b}" for b in bits)


def doc_sections(name):
    """Reads a legal text from the app repo: (last updated, {lang: markdown})."""
    src = (APP_REPO / "docs" / name).read_text()
    updated = re.search(r"Last updated: ([^*]+)\*", src).group(1).strip()
    nl = src.split("## Nederlands", 1)[1].split("## English", 1)[0]
    en = src.split("## English", 1)[1]
    return updated, {"nl": nl, "en": en}


def fill(text, lang):
    """Fills [NAAM], [ADRES], [KVK] and [E-MAIL] (already HTML-escaped text)."""
    pending = T[lang]["pending"]
    text = text.replace("[NAAM]", esc(OWNER_NAME) or f"Troefcall {pending}")
    text = text.replace("[ADRES]", esc(OWNER_ADDRESS) or pending)
    text = text.replace("[KVK]", esc(OWNER_KVK) or pending)
    if SUPPORT_EMAIL:
        return text.replace("[E-MAIL]", f'<a href="mailto:{SUPPORT_EMAIL}">{SUPPORT_EMAIL}</a>')
    # No address yet: point to the in-app Help instead.
    help_ = ("Stuur ons een bericht via de app: startscherm &gt; Hulp." if lang == "nl"
             else "Send us a message in the app: home screen &gt; Help.")
    text = re.sub(r"(Mail naar|Email) \[E-MAIL\]\.", help_, text)
    return text.replace("[E-MAIL]", pending)


def md_paragraphs(md, lang):
    out = []
    for para in re.split(r"\n\s*\n", md.strip()):
        lines = [line.strip() for line in para.splitlines() if line.strip()]
        if not lines or lines == ["---"]:
            continue
        # A paragraph followed by "- item" lines becomes text + a list.
        text = " ".join(l for l in lines if not l.startswith("- ") and not items_started(lines, l))
        items, cur = [], None
        for l in lines:
            if l.startswith("- "):
                cur = [l[2:]]
                items.append(cur)
            elif cur is not None:
                cur.append(l)
        html = fill(re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", esc(text)), lang)
        out.append(f"<p>{html}</p>")
        if items:
            lis = "".join(f"<li>{fill(esc(' '.join(i)), lang)}</li>" for i in items)
            out.append(f"<ul>{lis}</ul>")
    return "\n".join(out)


def items_started(lines, line):
    """True for a continuation line of a "- item" (it comes after the first item)."""
    first = next((i for i, l in enumerate(lines) if l.startswith("- ")), None)
    return first is not None and lines.index(line) > first


def legal_page(lang, key, doc, title_key):
    t = T[lang]
    updated, secs = doc_sections(doc)
    body = f"""
<article class="wrap doc">
  <h1>{esc(t[title_key])}</h1>
  <p class="meta">{esc(t['updated'])}: {esc(updated)}</p>
  {md_paragraphs(secs[lang], lang)}
</article>"""
    return page(lang, key, f"{t[title_key]} – Troefcall", t["desc"], body)


def privacy(lang):
    return legal_page(lang, "privacy", "privacy-policy.md", "privacy_title")


def terms(lang):
    return legal_page(lang, "terms", "terms-of-use.md", "terms_title")


def support(lang):
    t = T[lang]
    faq = "\n".join(
        f'<details class="card"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in t["faq"])
    body = f"""
<article class="wrap doc">
  <h1>{esc(t['support_title'])}</h1>
  <p class="lead-dark">{esc(t['support_lead'])}</p>
  <h2>{esc(t['contact_h'])}</h2>
  {contact_html(lang)}
  <h2>{esc(t['faq_h'])}</h2>
  <div class="faq">{faq}</div>
  <p><a href="{href(PATHS[lang]['delete'])}">{esc(t['delete'])}</a> · <a href="{href(PATHS[lang]['privacy'])}">{esc(t['privacy_title'])}</a></p>
</article>"""
    return page(lang, "support", f"{t['support_title']} – Troefcall", t["desc"], body)


def delete(lang):
    t = T[lang]
    steps = "\n".join(f"<li>{esc(s)}</li>" for s in t["delete_app_steps"])
    mail = (f'<p><a class="button" href="mailto:{SUPPORT_EMAIL}?subject={"Account%20verwijderen" if lang == "nl" else "Delete%20account"}">{SUPPORT_EMAIL}</a></p>'
            if SUPPORT_EMAIL else f"<p>{esc(t['contact_app'])}</p>")
    body = f"""
<article class="wrap doc">
  <h1>{esc(t['delete_title'])}</h1>
  <p class="lead-dark">{esc(t['delete_lead'])}</p>
  <h2>{esc(t['delete_app_h'])}</h2>
  <ol>{steps}</ol>
  <h2>{esc(t['delete_mail_h'])}</h2>
  <p>{esc(t['delete_mail'])}</p>
  {mail}
  <h2>{esc(t['delete_what_h'])}</h2>
  <p>{esc(t['delete_what'])}</p>
</article>"""
    return page(lang, "delete", f"{t['delete_title']} – Troefcall", t["desc"], body)


# Links shared from the app: /open/#join/CODE, #ref/CODE or #challenge?d=…
# WhatsApp only makes https links tappable; this page opens the app from one.
# Everything after the # stays in the browser and never reaches the server.
OPEN_JS = """
// A second link in the same tab changes only the part after the #.
addEventListener('hashchange', function () { location.reload(); });
(function () {
  var m = /^#(join|ref)\\/([A-Za-z0-9]{4,8})$/.exec(location.hash);
  var c = /^#challenge\\?([\\w\\-.~%=&+]{1,300})$/.exec(location.hash);
  var kind = m ? m[1] : c ? 'challenge' : null;
  if (!kind) return;
  var url = 'com.troefcall.app://' + (m ? m[1] + '/' + m[2].toUpperCase() : 'challenge?' + c[1]);
  document.querySelectorAll('[data-kind]').forEach(function (e) { e.hidden = e.dataset.kind !== kind; });
  if (m) { var b = document.getElementById('code'); b.textContent = m[2].toUpperCase(); b.hidden = false; }
  var a = document.getElementById('open');
  a.href = url;
  a.hidden = false;
  var other = document.querySelector('a.lang');
  if (other) other.href += location.hash;
})();
"""


def open_app(lang):
    t = T[lang]
    nl = lang == "nl"
    lines = {
        "none": "Open de app Troefcall op je telefoon." if nl else "Open the Troefcall app on your phone.",
        "join": "Je bent uitgenodigd voor een potje. Dit is de code van de kamer:" if nl else "You are invited to a game. This is the room code:",
        "ref": "Speel mee! Met deze code krijgen jullie allebei munten:" if nl else "Come and play! With this code you both get coins:",
        "challenge": "Iemand daagt je uit voor de puzzel van vandaag. Kun jij beter?" if nl else "Someone challenges you to today's puzzle. Can you do better?",
    }
    texts = "\n  ".join(f'<p class="lead-dark" data-kind="{k}"{"" if k == "none" else " hidden"}>{esc(v)}</p>' for k, v in lines.items())
    title = "Speel mee met Troefcall" if nl else "Come and play Troefcall"
    body = f"""
<article class="wrap doc center">
  <h1>{esc(title)}</h1>
  {texts}
  <p id="code" hidden style="font-size:44px;font-weight:900;letter-spacing:.15em;margin:.3em 0"></p>
  <p><a id="open" class="button" href="#" hidden>Open Troefcall</a></p>
  <p>{"Heb je de app nog niet? Hij is gratis." if nl else "Don't have the app yet? It's free."}</p>
  {store_buttons(t, center=True)}
</article>
<script>{OPEN_JS}</script>"""
    return page(lang, "open", f"{title} 🃏", t["desc"], body).replace(
        "<head>", '<head>\n<meta name="robots" content="noindex">', 1)


def not_found():
    body = f"""
<article class="wrap doc center">
  <h1>404</h1>
  <p>{esc(T['nl']['notfound'])} / {esc(T['en']['notfound'])}</p>
  <p><a class="button" href="{href('/')}">{esc(T['nl']['back_home'])}</a></p>
</article>"""
    return page("nl", "home", "404 – Troefcall", T["nl"]["desc"], body)


def write(path, text):
    p = OUT / path.lstrip("/")
    if path.endswith("/"):
        p = p / "index.html"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text)


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(ROOT / "src" / "assets", OUT / "assets")
    if (ROOT / "src" / "shots").exists():
        shutil.copytree(ROOT / "src" / "shots", OUT / "assets" / "shots")
    # Admin page (not linked, not indexed; all power is checked by the database).
    shutil.copytree(ROOT / "src" / "beheer", OUT / "beheer")
    for lang in ("nl", "en"):
        write(PATHS[lang]["home"], home(lang))
        write(PATHS[lang]["privacy"], privacy(lang))
        write(PATHS[lang]["terms"], terms(lang))
        write(PATHS[lang]["support"], support(lang))
        write(PATHS[lang]["delete"], delete(lang))
        write(PATHS[lang]["open"], open_app(lang))
    (OUT / "404.html").write_text(not_found())
    (OUT / ".nojekyll").write_text("")
    if DOMAIN:
        (OUT / "CNAME").write_text(DOMAIN + "\n")
    urls = "\n".join(f"  <url><loc>{base_url()}{PATHS[l][k]}</loc></url>"
                     for l in ("nl", "en") for k in ("home", "privacy", "terms", "support", "delete"))
    (OUT / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n')
    (OUT / "robots.txt").write_text(f"User-agent: *\nDisallow: /beheer/\nAllow: /\nSitemap: {base_url()}/sitemap.xml\n")
    print("Built", sum(1 for _ in OUT.rglob("*.html")), "pages into", OUT)


if __name__ == "__main__":
    main()
