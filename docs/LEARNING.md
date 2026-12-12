# Teach JARVIS a personal skill

On Windows, open **Start-JARVIS-Offline.cmd** or **Start-JARVIS-Desktop.cmd**. Click **LEARN** before startup or while the assistant is idle. You can type lessons there without granting microphone access. For spoken lessons, close the panel, initialise and say “Hey Jarvis” or press Space. The typed panel only accepts learning commands. A routine requires separate review on the running HUD.

## Learn a rule from examples

Speak the first line, wait for the suggested rule, then try each subsequent line as a separate turn.

```text
train price example 2 se 25 aur 3 se 35 aur 10 se 105
test skill 20
save skill
skill price 25
```

The inferred formula is ten times the input plus five. The preview returns 205 and the saved skill returns 255. Type `train price: 2 => 25; 3 => 35; 10 => 105` for the same lesson. Test an input outside your examples before saving. Several different rules can agree on a small sample.

JARVIS searches its registered tools, a limited set of two-step text transformations, simple text prefixes and suffixes, and linear numeric rules. Give 2–8 distinct inputs, with at least three points for a new linear formula. Each side may have up to 100 characters. A new rule must reproduce all supplied results. Unsupported patterns remain unsaved.

## Shortcuts

| Teach | Use |
| --- | --- |
| `seekho marks matlab exam score` | `skill marks 40 10 4 1` |
| `seekho mantra matlab bolo Pehle concepts phir practice` | `mantra` |
| `सीखो मेरा नाम मतलब बोलो लविश` | `मेरा नाम` |
| `khud seekho shabd gino` then `save skill` | `skill shabd gino Aaj ka plan` |
| `jab main bolu study time tab calculator kholo` then `save skill` | `study time`, then review and use the task confirmation code |
| `teach morning: routine: app Calculator ;; app Notepad` then `save skill` | `morning`, then review the apps |
| `teach checklist mode: trim-lines > dedupe-lines > checklist` | `skill checklist mode Physics\nMaths\nPhysics` |

Direct tool names and replies save immediately when the name is new. For inferred rules, routines, replacements and removals, say **save skill** within two minutes on the same connection. **Cancel skill** discards the proposal. Reviewing a lesson does not authorise desktop actions. A routine always goes through the existing task review.

## Inspect or change a lesson

- **My skills** lists the first 30 names. Use **my skills marks** to filter.
- **Show skill price** displays the saved rule.
- Teach the same name again to propose a correction. The original stays active until you save.
- **Forget skill price** followed by **save skill** removes one skill.

## How local learning works

The bridge stores up to 1,000 named rules under `%USERPROFILE%\JARVIS\learning\skills.json`. This is a plain-text file. It stores the resulting rule, including any fixed text, replies or routine arguments. The rule file omits raw training pairs. Keep private credentials out of lessons. Voice services may process audio online and the HUD can display your lesson. Use the typed panel for local testing.

Named tools, examples, replies and stored routines can work without a model. For a new description such as `khud seekho heading count matlab count the words in a heading`, Offline mode can ask a running local Ollama model for up to four registered tool names. If a proposal fails validation or its sample run, JARVIS can ask once for a correction. Check the proposed workflow on your own input before saving. This process does not retrain the base model, install packages, generate executable plugins or grant access to new accounts. See the [tool list](TOOLS.md) and [workflow guide](WORKFLOWS.md).
