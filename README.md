# syoon291.github.io

[Steven Yoon’s portfolio](https://syoon291.github.io/) includes six interactive previews, links to the public apps, and [build notes](https://syoon291.github.io/work/) that explain how they work. The previews run on sample data and reset each time they open.

| Project | Try it | Read the code |
| --- | --- | --- |
| Nihongo Ears | [Practice spoken Japanese](https://syoon291.github.io/nihongo/) | [nihongo](https://github.com/syoon291/nihongo) |
| genki | [Log meals and workouts](https://syoon291.github.io/genki/) | [genki](https://github.com/syoon291/genki) |
| tane | [Explore a sample library](https://syoon291.github.io/tane/?demo=1#today) | [tane](https://github.com/syoon291/tane) |
| shiori | [Capture and queue tasks](https://syoon291.github.io/shiori/) | [shiori](https://github.com/syoon291/shiori) |
| Freedom Calculator | [Model a savings goal](https://syoon291.github.io/tools/freedom/) | [tools/freedom](tools/freedom/) |
| Liftlog | [Plan a training week](https://syoon291.github.io/workout/) | [workout](workout/) |

## Run locally

The site uses plain HTML, CSS and JavaScript. Serve the repository root with `python3 -m http.server 8702` and open [localhost:8702](http://localhost:8702/). The four apps hosted in separate repositories open on the public domain.

## Check a change

```sh
python3 .github/scripts/check_no_remote_scripts.py
python3 .github/scripts/check_internal_links.py
```

Test both layouts, keyboard navigation and the mobile menu at 320px. Keep fonts and speech samples local. Several apps share this origin, so the site cannot load third-party scripts.

[Architecture](docs/architecture.md) covers routes, preview behavior and GitHub Pages deployment. The [design guide](docs/DESIGN.md) covers artwork, typography and accessibility.
