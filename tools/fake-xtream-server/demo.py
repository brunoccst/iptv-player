"""The demo library (FAKE_PANEL_DEMO=1): invented titles, channels and covers for the documentation's pictures (D-276).

Nothing here is a real film, channel or provider.
"""

import random
from html import escape

# (title, year, versions, category, rating, plot). A version is "LANG QUALITY"; several make one title with a picker.
MOVIES = [
    ("Harbour of Glass", 2026, ["EN 4K", "DE 1080p"], "10", 8.6, "A lighthouse keeper finds letters to a town that no longer exists."),
    ("Night Freight", 2025, ["EN 4K"], "11", 8.2, "The last train over the mountains carries one passenger too many."),
    ("The Paper Planet", 2025, ["EN 1080p", "PT 1080p"], "12", 7.9, "Two siblings fold a world and fall into it."),
    ("Salt Road", 2024, ["EN 4K", "EN 1080p", "DE 1080p"], "10", 8.8, "A caravan crosses a dry sea in search of rain."),
    ("Orbit Nine", 2024, ["EN 4K"], "13", 7.7, "A repair crew hears a knock from outside the station."),
    ("Copper Wolves", 2023, ["EN CAM"], "11", 7.4, "A mining town hires the wrong guards."),
    ("Small Hours", 2023, ["EN 1080p"], "10", 8.1, "Five strangers share a night bus."),
    ("Tidewalker", 2022, ["EN 4K"], "11", 8.3, "When the sea leaves, somebody has to follow it."),
    ("Lantern Street", 2022, ["EN 1080p", "DE 1080p"], "12", 7.2, "A street that is only there after dark."),
    ("The Quiet Summit", 2021, ["EN 4K"], "10", 8.0, "One mountain, two rivals, no radio."),
    ("Ember Valley", 2021, ["EN 1080p"], "11", 6.9, "A firefighter returns to the valley she grew up in."),
    ("Moss and the Moon", 2020, ["EN 1080p"], "12", 7.8, "A small robot waters a garden on the moon."),
    ("Signal Lost", 2020, ["EN 1080p"], "13", 7.1, "The probe answers, forty years early."),
    ("Deep Orchard", 2019, ["EN 1080p"], "14", 8.4, "A year among the oldest apple trees."),
]

# (title, year, category, rating, plot, episodes per season)
SERIES = [
    ("Signal North", 2025, "30", 8.7, "A radio station at the edge of the ice receives tomorrow's news.", [4, 3]),
    ("Low Orbit", 2024, "31", 8.1, "Life on the cheapest space station.", [3]),
    ("Marlow and Finch", 2023, "30", 7.8, "Two detectives, one desk.", [3, 3]),
    ("Greenhouse", 2022, "30", 8.4, "A family grows the last garden in the city.", [3]),
    ("Deep Field", 2021, "31", 7.6, "A telescope sees something looking back.", [3]),
    ("Pocket Comets", 2023, "32", 8.0, "Three friends and a comet that fits in a jar.", [3]),
]

EPISODES = ["Pilot", "The Long Way", "Static", "First Light", "Low Tide", "The Visitor"]

# (id, name, category, XMLTV id, keeps recordings, programmes)
LIVE = [
    ("301", "North News HD", "1", "north.news", True, ["Morning Briefing", "World Report", "Business Hour", "Headlines"]),
    ("302", "Summit Sports FHD", "2", "summit.sports", True, ["Match Day Live", "Highlights", "Studio Talk"]),
    ("303", "Weather Now", "1", "weather.now", False, ["Forecast", "Storm Watch"]),
    ("304", "Arena One", "2", "arena.one", True, ["Arena Live", "Warm-up"]),
    ("305", "Lantern Kids", "3", "lantern.kids", False, ["Cartoon Club", "Story Time", "Science Kids"]),
    ("306", "Cinema Harbour", "4", "cinema.harbour", True, ["Afternoon Film", "Short Cuts", "Late Film"]),
    ("307", "Harbour News", "1", "harbour.news", False, ["City Desk", "Evening Edition"]),
    ("308", "Trail Outdoors", "2", "trail.outdoors", False, ["Peak Season", "River Run"]),
]

PALETTES = [
    ("#0b1d3a", "#e0745a", "#f7d59c"),
    ("#14122b", "#7a3e9d", "#ff9e7a"),
    ("#0a2a2f", "#2f8f83", "#ffe1a0"),
    ("#2b0f17", "#c2413b", "#ffc27a"),
    ("#0c1430", "#3c63c9", "#bfe3ff"),
    ("#1d1a12", "#a8762c", "#ffe7b0"),
    ("#10231a", "#4b9a5b", "#e9f7b5"),
]


def categories(*pairs: tuple[str, str]) -> list[dict]:
    return [{"id": i, "name": name} for i, name in pairs]


def catalog() -> dict:
    movies = []
    for index, (title, year, versions, category, rating, plot) in enumerate(MOVIES):
        for number, version in enumerate(versions):
            language, quality = version.split()
            suffix = quality if quality == "CAM" else f"[{quality}]"
            movies.append(
                {
                    "id": str(1000 + index * 10 + number),
                    "name": f"{language} - {title} ({year}) {suffix}",
                    "category": category,
                    "media": "demo-movie",
                    "container": "mp4",
                    "rating": rating,
                    "plot": plot,
                    "genre": {"10": "Drama", "11": "Action", "12": "Family", "13": "Science fiction", "14": "Documentary"}[category],
                    "duration": 600,
                }
            )
    # Listed oldest first: the panel dates them by position, and the newest comes first in the apps.
    movies.reverse()
    series = []
    for index, (title, year, category, rating, plot, seasons) in enumerate(SERIES):
        series.append(
            {
                "id": str(2000 + index),
                "name": f"EN - {title} ({year})",
                "category": category,
                "rating": rating,
                "plot": plot,
                "genre": "Drama",
                "seasons": [
                    {
                        "number": season + 1,
                        "episodes": [
                            {
                                "id": str(20000 + index * 100 + season * 10 + n),
                                "num": n + 1,
                                "title": EPISODES[(season * 3 + n) % len(EPISODES)],
                                "media": "demo-movie",
                                "container": "mp4",
                                "duration": 600,
                            }
                            for n in range(count)
                        ],
                    }
                    for season, count in enumerate(seasons)
                ],
            }
        )
    series.reverse()
    return {
        "credentials": {"username": "demo", "password": "demo"},
        "vodCategories": categories(("10", "Drama"), ("11", "Action"), ("12", "Family"), ("13", "Science fiction"), ("14", "Documentary")),
        "seriesCategories": categories(("30", "Drama series"), ("31", "Science fiction series"), ("32", "Kids series")),
        "liveCategories": categories(("1", "News"), ("2", "Sports"), ("3", "Kids"), ("4", "Cinema")),
        "movies": movies,
        "series": series,
        "live": [{"id": i, "name": name, "category": c, "epg": epg, "catchup": up} for i, name, c, epg, up, _ in LIVE],
    }


def epg_shows() -> dict:
    return {channel_id: shows for channel_id, _, _, _, _, shows in LIVE}


def art(kind: str, width: int, height: int, item_id: str, title: str) -> str:
    """A night landscape per title, the same every time. Posters carry their title."""
    pick = random.Random(f"art{title or item_id}")
    dark, middle, light = PALETTES[sum(map(ord, title or item_id)) % len(PALETTES)]
    svg = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        f'<defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="{dark}"/>',
        f'<stop offset=".7" stop-color="{middle}"/><stop offset="1" stop-color="{light}"/></linearGradient></defs>',
        '<rect width="100%" height="100%" fill="url(#g)"/>',
    ]
    if kind == "logo":
        initials = "".join(word[0] for word in title.split()[:2])
        svg.append(
            f'<text x="50%" y="64%" fill="#fff" font-family="sans-serif" font-weight="800" font-size="84" text-anchor="middle">{escape(initials)}</text>'
        )
        return "".join(svg) + "</svg>"
    for _ in range(30):
        x, y = pick.uniform(0, width), pick.uniform(0, height * 0.4)
        svg.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{pick.uniform(0.5, 1.6) * width / 500 + 0.3:.1f}" fill="#fff" opacity=".5"/>')
    x, y = width * pick.uniform(0.3, 0.75), height * pick.uniform(0.25, 0.42)
    radius = min(width, height) * pick.uniform(0.12, 0.2)
    svg.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{radius * 1.5:.0f}" fill="{light}" opacity=".2"/>')
    svg.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{radius:.0f}" fill="{light}"/>')
    for layer in range(3):
        base = height * (0.55 + 0.14 * layer)
        ridge = " ".join(f"{width * k / 7:.0f},{base + pick.uniform(-0.09, 0.05) * height:.0f}" for k in range(8))
        svg.append(f'<polygon points="0,{height} {ridge} {width},{height}" fill="{dark}" opacity="{0.45 + 0.27 * layer:.2f}"/>')
    if kind == "poster":
        lines: list[str] = []
        for word in title.split():
            if lines and len(lines[-1]) + len(word) < 11:
                lines[-1] += f" {word}"
            else:
                lines.append(word)
        for number, line in enumerate(lines):
            y = height - 30 - (len(lines) - 1 - number) * 38
            svg.append(
                f'<text x="50%" y="{y}" fill="#fff" font-family="Inter,sans-serif" font-weight="800" font-size="34" text-anchor="middle">{escape(line)}</text>'
            )
    return "".join(svg) + "</svg>"
