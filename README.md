# erokon

Kon's site for small games: https://kaizokonpaku.github.io/erokon/

- `/suss`: one thing on the board doesn't belong, and the quickest one to spot it gets the most. Eleven kinds of boards. There's
  also a quiz with your own pictures: one question, the same options for every picture, 1 to 8 players on one device
- `/bulge`: paper football, where you roll the ball with the hills you press into the pitch, and "don't pop it", where everybody
  pumps up the same bubble and gets out before it bursts. Or pick a picture and make parts of it bulge
- `/slap`: "the pile", where you slap two cards that are the same before anybody else does, and "flies". Or pick a picture and a
  cartoon hand slaps it wherever you press
- `/squash`: "the jar", where two blobs that are alike melt into a bigger one and your hand squashes it all down. Or pick a
  picture and squeeze parts of it, like with a hand or with all your fingers
- `/suck`: make a person in a lot of detail, then play with them on a 3D island. In the clean-up, whoever gets the most rubbish
  into the skip wins
- `/slingshot`: a 3D slingshot. Shoot stones, people, animals, walking things and your own 3D models at each other. Change and dress every one of them, bend them into a shape, and watch the shot again in slow motion. Or make a room: up to 8 friends and bots run around together, each with their own slingshot
- `/whack`: moles come up from under a 3D keyboard wearing a key, and you hit that key on yours. Seven ways to play, a tour with 24 levels and a big one at the end of every place, and a workshop for the keyboard, the hammer, who lives there and where it is. A phone shows the same keyboard and you type on its own, or tap the keys when it's on its side. Or make a room: up to 8 friends, everybody at their own keyboard

```sh
python3 tools/serve.py
```

- http://localhost:5180 is the site
- http://localhost:5180/suss/edit is where you set the question, the options and the pictures

All of them can be played against bots and with friends in a room, and most of them with several people around one screen.

Every game works with a mouse, trackpad, touch, pen, keyboard, TV remote or game controller:

| | move | press | size |
| --- | --- | --- | --- |
| keyboard, remote | arrows or WASD | space, enter | `+` and `-` |
| controller | left stick, d-pad | bottom button, triggers | shoulder buttons |

On a controller the right button goes to the menu and back, and the left one undoes.

The home page shows four games at a time. The buttons at the top go to the next four, and so do a swipe, page up and page down,
and the shoulder buttons of a controller. Inside a game the same things go to the game before or after it, and the logo goes home.

Once you've been there, a game also opens without internet, and what's on your device already isn't loaded again.

People in a room are connected straight to each other, so they can find out each other's internet address,
and in slingshot everyone gets a copy of the models someone brings. The free public server of [PeerJS](https://peerjs.com)
only helps them find each other. Some networks don't let two people connect. To try a room out in two tabs without that
server, open the game with `?nearby` in both, like http://localhost:5180/slap?nearby.

The ground in suck and slingshot is there twice: the small pictures in `assets/suck/ground/small/` are for starting quickly and
for phones, and the full ones take over once everything else is there.

The editor only runs on this computer. It saves to `assets/suss/game.json` and
`assets/suss/images/`. Commit and push to put the changes online. Everything else is plain HTML, CSS and JavaScript with no
build step, so any static host can serve this folder as it is.
