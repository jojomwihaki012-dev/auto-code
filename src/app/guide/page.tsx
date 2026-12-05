import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Cpu, BookOpen, ArrowRight } from "lucide-react";
import { CustomerCare } from "@/components/CustomerCare";
import { SiteNav } from "@/components/marketing/SiteNav";
import { SiteFooter } from "@/components/marketing/SiteFooter";

export const metadata: Metadata = {
  title: "How to Use CodeBona AI",
  description:
    "Nine steps from creating an account to shipping your first project with CodeBona AI — free trial, autonomous coding sessions, and M-Pesa subscription.",
};

const STEPS = [
  {
    step: "STEP 1",
    title: "Create an account",
    desc: "Register using your email address and password.",
  },
  {
    step: "STEP 2",
    title: "Start your free trial",
    desc: "New users receive a 30-minute free trial.",
  },
  {
    step: "STEP 3",
    title: "Describe your project",
    desc: "Tell CodeBona AI what website, application, or software you want to build.",
  },
  {
    step: "STEP 4",
    title: "Start coding",
    desc: "Click the Start Coding button to open the clean full-screen coding editor.",
  },
  {
    step: "STEP 5",
    title: "Watch the AI work",
    desc: "The AI writes code, runs the project, opens the live browser preview, analyses the result, detects problems, and continues improving the application.",
  },
  {
    step: "STEP 6",
    title: "Save your projects",
    desc: "Your code and projects are automatically saved to your account.",
  },
  {
    step: "STEP 7",
    title: "Continue using the platform",
    desc: "After the free trial expires, choose a monthly subscription and pay using M-Pesa.",
  },
  {
    step: "STEP 8",
    title: "Manage your account",
    desc: "Users can sign in, log out, access saved projects, and view their subscription status.",
  },
  {
    step: "STEP 9",
    title: "Get help",
    desc: "Contact customer support through WhatsApp or loggypay9@gmail.com.",
  },
];

export default function GuidePage() {
  return (
    <div className="min-h-screen bg-[#07070b] text-zinc-100 flex flex-col">
      <SiteNav />
      <main className="flex-1 p-4 sm:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link
            href="/workspace"
            className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Workspace
          </Link>
          <div className="flex items-center gap-4 text-xs">
            <Link href="/pricing" className="text-zinc-400 hover:text-cyan-300">
              Pricing
            </Link>
            <Link href="/security" className="text-zinc-400 hover:text-cyan-300">
              Security &amp; Privacy
            </Link>
          </div>
        </div>

        {/* Website Description */}
        <section className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-purple-600 to-cyan-500 flex items-center justify-center">
              <Cpu className="h-5 w-5 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">
              About CodeBona <span className="text-cyan-400">AI</span>
            </h1>
          </div>
          <div className="space-y-3 text-sm text-zinc-300 leading-relaxed">
            <p>
              CodeBona AI is an intelligent AI-powered coding platform designed
              to help users create, develop, test, and improve websites and
              software applications.
            </p>
            <p>
              With CodeBona AI, users can describe what they want to build and
              let the AI assist with planning, writing code, running
              applications, analysing browser previews, detecting errors, and
              improving the final result.
            </p>
            <p>
              The platform provides an integrated coding workspace with a clean
              full-screen editor, live browser preview, autonomous development
              tools, project saving, and user account management.
            </p>
            <p>
              CodeBona AI is designed for beginners, students, developers,
              entrepreneurs, and anyone who wants to turn ideas into working
              digital projects.
            </p>
            <p className="text-cyan-300 font-medium">
              Start with a 30-minute free trial, explore the coding experience,
              and upgrade to a monthly subscription for continued full access.
            </p>
          </div>
        </section>

        {/* How to Use CodeBona AI */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-purple-400" />
            <h2 className="text-xl font-bold text-white">
              How to Use CodeBona AI
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-5 space-y-2"
              >
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-cyan-400">
                  {item.step}
                </span>
                <h3 className="text-sm font-semibold text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Human Mode & keyboard automation */}
        <section className="rounded-2xl border border-zinc-800 bg-[#0f1017] p-6 sm:p-8 space-y-4">
          <h2 className="text-xl font-bold text-white">
            Human Mode — typing like a person
          </h2>
          <div className="space-y-3 text-sm text-zinc-300 leading-relaxed">
            <p>
              Human Mode is on by default in Demo and Library sessions.
              Instead of pasting whole blocks of code at once, the agent
              types character by character in the editor, the way a
              person would: variable speed, fast bursts, longer pauses
              at line breaks and punctuation, and the occasional typo
              that it immediately fixes with Backspace. The finished
              code is always exactly correct.
            </p>
            <p>
              The agent also works like normal keyboard automation:
              it moves the cursor, presses Enter and Tab, and finishes
              a file with Ctrl+S. When Typing display is set to
              Visible, those keyboard steps appear in the AI Activity
              feed; by default (Invisible) they are hidden, like the
              other typing indicators. Use the speed buttons in the
              editor (Slow ~25 WPM, Natural ~45 WPM, Fast ~65 WPM)
              to change the pace.
            </p>
            <p>
              Turn Human Mode off with the “Human Mode” switch in the
              editor header and code is applied instantly instead.
              While typing is in progress you can Pause typing, Resume
              it, or Stop it — stopping keeps the text typed so far
              and pauses the session, so you can resume from the same
              place. Pausing or stopping the session pauses typing too.
              Your Human Mode setting and typing speed are remembered
              on this device, so they survive a reload — and they are
              shared with VS Code through the bridge.
            </p>
            <p>
              <strong className="text-zinc-100">Stop after current file</strong> —
              turn on “Stop after file” in the editor header and the
              session stops cleanly (and saves) when the current file
              finishes, instead of auto-selecting the next task and
              typing indefinitely. It is off by default. On phones the
              Human Mode switch, speed buttons, Pause/Resume/Stop and
              “Stop after file” are in the editor header too — the
              header wraps to a second row, so nothing is hidden.
            </p>
            <p>
              <strong className="text-zinc-100">Coding length</strong> —
              when you start a session, choose how much code each task
              types: Short is the original short recipe, for a quick
              look; Long (the default) is the full expanded file —
              several hundred lines and several thousand characters,
              typed key by key; Full project adds the task’s supporting
              files (types, data, tests) after the main file. A Long
              file takes a real session to type at human speed, so
              plan for at least an hour. “Stop after file” stops
              cleanly after the current long file instead of moving
              on. A task is only marked done when all of its files
              are complete, so a Full project task is never marked
              done after just its first file.
            </p>
            <p>
              Work autosaves while a session is running: a save goes
              out shortly after typing pauses, at least every 10
              seconds during long typing runs, and always when a file
              completes or you stop or pause — so the saved workspace
              stays up to date. If the code editor itself fails to
              load (its bundled copy fails to load), you get a dismissible
              warning banner while a session is typing instead of a
              full-screen cover, so the status bar and your progress
              stay visible. The top bar shows “Saved HH:MM” while a
              session is running, so you can see at a glance that the
              workspace was actually saved, and when.
            </p>
            <p>
              <strong className="text-zinc-100">Working faster</strong> —
              press Ctrl/Cmd+K for the command palette (start, pause
              and stop, typing speed, code-only, and more),
              Ctrl/Cmd+P to search files and jump straight to one,
              and ? for the full shortcuts cheat sheet. While a
              session types, a progress bar under the top bar shows
              the current step, how many characters are typed out of
              the total, the estimated time left at the current
              speed, and what is queued next — so a long file is
              never a silent wait. When a session ends you get a
              short summary: files finished, tasks done, time spent
              coding, and characters typed.
            </p>
            <p>
              <strong className="text-zinc-100">Full-screen coding</strong> —
              when a session starts, the editor opens full-screen and
              fills the whole viewport. It scrolls with the caret as
              the file grows, so a long file types continuously from
              top to bottom instead of jumping back to the top. Press
              Esc (or the Esc button) to leave full-screen coding.
            </p>
            <p>
              <strong className="text-zinc-100">Code-only screen</strong> —
              while a session is coding, only code is on the screen:
              no navigation, panels, editor header, terminal,
              activity feed, status bar, or labels — just the code
              itself, filling the whole screen. It is on by default.
              Press Esc to leave it and return to the normal
              workspace (the session keeps typing); use the code icon
              in the editor header to go back in. While it is on,
              Ctrl/Cmd+Alt+P pauses or resumes typing and
              Ctrl/Cmd+Alt+X stops typing — there are no buttons with
              words on screen, and a small icon-only exit control
              appears when you hover. Turn it off in the session
              settings before you start and sessions run in the
              normal workspace instead. When a session stops or
              finishes, the normal workspace comes back on its own.
              If the code editor itself cannot load, the code is
              still shown as plain text in the code-only view, so
              the screen still holds only code.
            </p>
            <p>
              <strong className="text-zinc-100">Seeing the typing happen — or not</strong> —
              by default the typing is <em>invisible</em>: there is no
              “Human typing” badge, no live speed or key, and no
              typing steps in the Activity feed — the code area looks
              like a normal editor, and the code simply appears key
              by key. The typing underneath is unchanged (same
              variable speed, pauses and typo corrections). If you
              want the indicators back, use the “Typing hidden”
              switch in the editor header to turn Typing display to
              Visible: the “Human typing” badge (key being pressed
              right now, live speed in WPM), the status-bar line
              being typed, and the Backspace / Ctrl+S steps in the
              Activity feed all return. The choice is remembered on
              this device. It still only simulates typing rhythm
              inside this app’s own editor — it does not claim the
              agent is a human.
            </p>
            <p>
              <strong className="text-zinc-100">Task library</strong> — the
              workspace keeps a persistent record of which library
              tasks are done (shown in the right panel under “Task
              Library”, with the current cycle). The agent never picks
              a task it has already done; once every task has been
              done, a new cycle starts and the list resets. The
              record is stored server-side, so it survives reloads.
            </p>
            <p>
              <strong className="text-zinc-100">Keep-alive — long sessions stay alive</strong> —
              while a session runs, the app sends a small heartbeat
              every 30 seconds (a tiny server record — no file
              content), holds the Screen Wake Lock so the screen
              doesn’t sleep mid-file, and saves a resume state as
              typing goes. A 15,000-character Long file takes about
              45–50 minutes at Fast speed, and the heartbeat, wake
              lock and auto-save hold for the whole run. If the tab
              is hidden the browser may still slow timers down, but
              the session timer is timestamp-based so it catches up
              instead of resetting, and the heartbeat fires again
              the moment the tab comes back. When a work interval
              ends mid-file, typing pauses cleanly at the current
              keystroke and resumes automatically after the break —
              the file is never restarted and no character is lost.
              The top bar shows the keep-alive status while a
              session runs: “Alive · 12s ago” is the last successful
              heartbeat. Turn it off in the session settings
              (“Keep coding alive”) and the heartbeat and wake lock
              stop; the auto-save still runs, so nothing is lost.
            </p>
            <p>
              <strong className="text-zinc-100">Keyboard drivers — how keystrokes reach the editor</strong> —
              the session settings let you pick how the agent’s
              keystrokes are delivered. “Monaco (default)” sends them
              through the editor itself and is the most reliable in
              this app. “Synthetic events” dispatches real DOM
              keyboard events to the editor element — keydown, then
              keypress for keys that produce a character, then keyup,
              with the right key, code, keyCode and modifiers for
              Enter, Tab, Backspace, arrows, Ctrl+S, Ctrl+Z and
              Ctrl+F, in the same human-timing order as the typer.
              They are observable by any listener on the page, which
              is what keyboard automation needs — but they are
              synthetic, so the browser marks them
              isTrusted: false, Monaco does not insert text from
              them, and they cannot type into other apps or other
              tabs. “HID — unavailable in web” is shown disabled on
              purpose: a browser page cannot create a trusted
              OS-level HID device, and this app does not pretend
              otherwise. Real HID typing is a desktop-app job: on
              Linux it uses uinput, on Windows SendInput, on macOS
              CGEvent — each needing a signed native helper (or the
              desktop app itself) and the user’s explicit permission
              (on macOS, Accessibility permission in System Settings),
              and typing only into the application the user
              explicitly targeted. No kernel driver is installed by
              the web app, and nothing here bypasses OS security.
              Whichever driver is picked, keep-alive, code-only
              mode, invisible typing, long coding and auto-save all
              work the same.
            </p>
            <p>
              <strong className="text-zinc-100">Resume after a reload</strong> —
              if the browser reloads, the tab closes, or the network
              drops mid-file, the workspace offers to resume when
              you come back: “Coding was interrupted — Resume
              coding?” picks up exactly where typing stopped, from
              the saved file and the recorded position, with no text
              lost and nothing retyped. Deliberately stopping a
              session, or letting its timer finish, clears that
              offer — those are finished sessions, not
              interruptions. Keep-alive cannot keep a closed browser
              or a shut-down computer alive, and it never extends a
              trial or subscription: if your access ends mid-session,
              the heartbeat reports it and the session stops cleanly,
              with your typed code saved.
            </p>
            <p className="text-zinc-400">
              Human Mode only simulates typing speed and rhythm inside
              this app’s own editor. It does not claim the agent is a
              human, and it must not be used to impersonate a person
              anywhere else.
            </p>
          </div>
        </section>

        <CustomerCare />

        <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-r from-violet-600/15 to-cyan-500/15 p-6 text-center">
          <h2 className="text-lg font-bold text-white">Ready to build something?</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Create a free account — your 30-minute trial starts when you press Start Coding.
          </p>
          <Link href="/login?mode=register" className="btn-primary mt-4">
            Create free account <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
      </main>
      <SiteFooter />
    </div>
  );
}
