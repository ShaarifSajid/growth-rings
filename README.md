# Growth Rings

A tree that grows when you train and droops when you stop, drawn from your [Hevy](https://www.hevyapp.com) workouts. An independent project for Hevy Labs, not made or endorsed by Hevy.

- Every working set grows the tree, for good. Its health goes up and down, and it can never die.
- Each branch is a muscle group. Leave one out and its leaves dry up.
- Streaks count weeks, not days, so rest days cost nothing. Weekly quests grow apples, and milestones bring visitors.
- Inside the trunk, every week of your training is a ring, and long breaks leave dark bands.

## Run it

Needs Node 20 or newer. There is nothing to install.

    npm start     # http://localhost:4102
    npm test

Without any setup you can look around with a made-up lifter at `/?demo`.

## Connect Hevy

1. Create an OAuth app at https://developers.hevy.com/apps with the scopes `read-workout` and `read-exercise`.
2. Set its redirect URI to `<address of the app>/oauth/callback`, for example `http://localhost:4102/oauth/callback`.
3. Copy `.env.example` to `.env.rings` and fill it in. Never commit that file.

With Hevy Pro you can instead use a personal key in `HEVY_API_KEY`, on your own computer only.

## Host it

On [Render](https://render.com), create a new Blueprint from this repo. `render.yaml` sets everything except `HEVY_CLIENT_ID` and `HEVY_CLIENT_SECRET`, which you add under Environment.

Elsewhere, the `Dockerfile` runs anywhere that takes a container. Set the variables from `.env.example` in the host's own settings. `/healthz` answers health checks. Without Hevy details it runs as a sample-only demo.

## Privacy

Read-only access and no database. Workouts stay in server memory for up to five minutes, sign-in is an encrypted cookie, and choices are saved in the browser. No AI service receives your data. See `/privacy` in the app.

## Good to know

- Records use an estimated one-rep max (Epley, reps capped at 15). It is a guide, not a tested max.
- The tree's name and weekly goal live in one browser. Its size, health and streaks are worked out from the Hevy log.
- The rules of the game are in `apps/rings/public/life.js`.
