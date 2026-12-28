# syoon291.github.io

[Steven Yoon’s portfolio](https://syoon291.github.io/) includes seven interactive previews, links to the public apps, and [build notes](https://syoon291.github.io/work/) that explain how they work. The previews run on sample data and reset each time they open.

| Project | Try it | Read the code |
| --- | --- | --- |
| Side Trips | [Take a day guide offline](https://syoon291.github.io/side-trips/) | [side-trips](side-trips/) |
| Nihongo Ears | [Practice spoken Japanese](https://syoon291.github.io/nihongo/) | [nihongo](https://github.com/syoon291/nihongo) |
| genki | [Log meals and workouts](https://syoon291.github.io/genki/) | [genki](https://github.com/syoon291/genki) |
| tane | [Explore a sample library](https://syoon291.github.io/tane/?demo=1#today) | [tane](https://github.com/syoon291/tane) |
| shiori | [Capture and queue tasks](https://syoon291.github.io/shiori/) | [shiori](https://github.com/syoon291/shiori) |
| Freedom Calculator | [Model a savings goal](https://syoon291.github.io/tools/freedom/) | [tools/freedom](tools/freedom/) |
| Liftlog | [Plan a training week](https://syoon291.github.io/workout/) | [workout](workout/) |

## Take Side Trips on your phone

[Open Side Trips](https://syoon291.github.io/side-trips/) in Safari or Chrome. Choose **Add to Home Screen** from Share on iPhone or the browser menu on Android. Open the new icon online and wait for **Ready offline**. All six walks, four street maps, photos and phrases travel with you.

[Save the 13-page pocket guide](side-trips/six-walks.pdf) for the six original walks with maps and phrases. In the app, choose **Offline** → **All six walks (PDF)**. For an edited itinerary, choose **Save a day or calendar** instead.

Day links share a city and day. To move edited plans to a new device, use **Backup & restore** on both devices. Keep the JSON file private.

## Run locally

The site uses plain HTML, CSS and JavaScript. Serve the repository root with `python3 -m http.server 8702` and open [localhost:8702](http://localhost:8702/). The four apps hosted in separate repositories open on the public domain.

## Check a change

```sh
python3 .github/scripts/check_no_remote_scripts.py
python3 .github/scripts/check_internal_links.py
python3 -B .github/scripts/test_navigation.py
node --test .github/scripts/liftlog.test.cjs .github/scripts/side-trips/*.test.cjs
```

Use Node 24 or later for the tests. After a Side Trips asset changes, run `node .github/scripts/side-trips/cache-version.cjs --write` before testing.

Test both layouts, keyboard navigation and the mobile menu at 320px. Keep fonts and speech samples local. Several apps share this origin, so the site cannot load third-party scripts.

[Architecture](docs/architecture.md) covers routes, preview behavior and GitHub Pages deployment. The [design guide](docs/DESIGN.md) covers artwork, typography and accessibility.
