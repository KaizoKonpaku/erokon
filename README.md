# erokon

Kon's site for small games: https://kaizokonpaku.github.io/erokon/

- `/suss`: one question, the same options for every picture, 1 to 8 players on one device
- `/bulge`: pick a picture and make parts of it bulge, all inside the browser
- `/squash`: pick a picture, then drag or pinch parts of it like rubber. They jiggle back or stay
- `/slap`: pick a picture and a cartoon hand slaps it wherever you press
- `/suck`: make a person in a lot of detail, then play with them on a 3D island
- `/slingshot`: a 3D slingshot. Shoot stones, people, animals, walking things and your own 3D models at each other. Change and dress every one of them, bend them into a shape, and watch the shot again in slow motion. Or make a room: up to 8 friends and bots run around together, each with their own slingshot
- `/whack`: moles come up from under a 3D keyboard wearing a key, and you hit that key on yours. Seven ways to play, a tour with 24 levels and a big one at the end of every place, and a workshop for the keyboard, the hammer, who lives there and where it is. On a phone you get a smaller keyboard with big keys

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

People in a slingshot room are connected straight to each other, so they can find out each other's internet address, and
everyone gets a copy of the models someone brings. The free public server of [PeerJS](https://peerjs.com) only helps them
find each other. Some networks don't let two people connect. To try a room out in two tabs without that server, open
http://localhost:5180/slingshot?nearby in both.

The editor only runs on this computer. It saves to `assets/suss/game.json` and
`assets/suss/images/`. Commit and push to put the changes online. Everything else is plain HTML, CSS and JavaScript with no
build step, so any static host can serve this folder as it is.
