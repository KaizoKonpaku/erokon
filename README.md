# erokon

Kon's site for small games: https://kaizokonpaku.github.io/erokon/

- `/suss`: one question, the same options for every picture, 1 to 8 players on one device
- `/bulge`: pick a picture and make parts of it bulge, all inside the browser
- `/squash`: pick a picture, then drag or pinch parts of it like rubber. They jiggle back or stay
- `/slap`: pick a picture and a cartoon hand slaps it wherever you press
- `/suck`: make a person in a lot of detail, then play with them on a 3D island
- `/slingshot`: a 3D slingshot, two people to hit, and any 3D model you bring

```sh
python3 tools/serve.py
```

- http://localhost:5180 is the site
- http://localhost:5180/suss/edit is where you set the question, the options and the pictures

Every game works with a mouse, trackpad, touch, pen, keyboard, TV remote or game controller:

| | move | press | size |
| --- | --- | --- | --- |
| keyboard, remote | arrows or WASD | space, enter | `+` and `-` |
| controller | left stick, d-pad | bottom button, triggers | shoulder buttons |

On a controller the right button goes to the menu and back, and the left one undoes.

The editor only runs on this computer. It saves to `assets/suss/game.json` and
`assets/suss/images/`. Commit and push to put the changes online. Everything else is plain HTML, CSS and JavaScript with no
build step, so any static host can serve this folder as it is.
