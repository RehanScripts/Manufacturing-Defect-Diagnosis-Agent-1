# Manufacturing Defect Diagnosis Agent

An end-to-end simulation of quality control in a CNC machining plant. Four simulated machines produce parts, a hidden fault creates defects, and an agent works out the root cause. A person approves the diagnosis and the fix, and the next batches show whether the fix worked.

![Diagnosis screen](docs/diagnosis.png)

Everything runs in the browser. There is no backend, no account, no API key and no external service.

## Run it

You need Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build in `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm test` | Unit and workflow tests |
| `npm run lint` | ESLint |
| `npm run evaluate` | Measures the agent on 20,000 simulated cases |
| `npm run calibrate` | Relearns the probability tables in `src/sim/model.json` |

## Deploy to Vercel

Import the repository in Vercel and deploy. `vercel.json` already contains the build command, the output folder and the rewrite that makes page reloads work. No environment variables are needed.

## Try it

1. Click **Load Scenario** and choose **A**. An overdue tool looks guilty, but the measurement says otherwise.
2. Go through the seven steps yourself, or click **Auto-run** to let a simulated engineer accept every proposal.
3. Close the case to see the fault the simulator had hidden.

| Scenario | What it shows |
| --- | --- |
| A | A misleading first clue, corrected by measurement |
| B | A straightforward tool wear case |
| C | A missing production record stops the agent |
| D | A crack needs a senior engineer's release |
| E | A cause the agent does not know, so it escalates |
| F | The first fix fails, the case reopens and recovers |

You can also run shifts on the **Production Line** page until a machine raises an alarm, or report a defect by hand under **New Investigation**.

## How it works

```text
Production → Alarm → Image check → Evidence → Hypotheses → Physical check
     ↑                                             ↑             ↓
     └── Monitoring ← Corrective action ← Diagnosis (approved by a person)
              └── fix failed: reopen with that result as evidence
```

- **Plant.** Each machine has at most one hidden fault. It changes the defect rate and the recorded signals. Machines also have harmless deviations, so "out of limits" does not always mean "the cause".
- **Image check.** Simulated photos are aligned with the nominal drawing, subtracted and classified from the remaining pixels. Uploaded photos have no drawing, so only thin marks such as scratches and cracks can be found.
- **Reasoning.** A naive Bayes model scores seven hypotheses, including "none of the known causes". The next check is the one expected to remove the most uncertainty.
- **Safeguards.** There is no diagnosis without a physical measurement. The agent cannot approve anything, and it escalates cracks, missing records and unclear cases.
- **Outcome.** A repair only works if the approved cause is the real one. Three monitoring batches are compared with the original batch using a Fisher exact test.

The agent never reads the hidden fault. A test changes the hidden data and checks that the scores stay the same.

## How good is it?

From `npm run evaluate`:

| Method | Correct cause | Checks per case |
| --- | --- | --- |
| Records only | 82.5% | 0 |
| Agent chooses the checks | 95.3% | 1.21 |
| Random checks | 92.2% | 1.77 |

The image check classified all 1,000 simulated test images correctly. These images are clean and uniform, so this says little about real photos.

## Limits

- All data is simulated. The agent learned from the same kind of plant it is tested on, so real accuracy would be lower.
- The agent is a statistical model, not a language model or a neural network.
- It assumes one fault per machine at a time.
- Detection on uploaded photos is basic and can mistake edges or shadows for defects.
- Data is stored in the browser's local storage. Each browser has its own copy, and there are no user accounts.

## Project structure

```text
src/sim/          Simulation and agent, plain JavaScript without React
  plant.js        Machines, faults and batches
  image.js        Simulated inspection camera
  vision.js       Defect detection
  inference.js    Hypothesis scoring and check selection
  engine.js       The case workflow
  scenarios.js    The six prepared scenarios
src/lib/          Connects the simulation to React, storage and reports
src/components/   User interface
src/routes/       One file per page
tests/            Unit and workflow tests
scripts/          Calibration and evaluation
```

Built with React, Vite, TanStack Router, Tailwind CSS, Radix UI and Recharts.
