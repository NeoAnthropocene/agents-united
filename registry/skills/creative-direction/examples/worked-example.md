# Worked example: a poster for a bicycle repair shop

**Brief.** A0 poster. Approved headline: "We fix what others throw away". Approved colours: black, white, orange. Picture idea: open. Drawn with code, no photographs.

**The offer.** The lead dropped "a shiny new bicycle" because it says "buy". These three passed the test.

```text
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" offer --project "<absolute project folder>" --piece bike-poster --idea "A worn chain crosses the sheet and one new orange link closes the gap" --idea "A bicycle lies in a bin with its front wheel still turning" --idea "One spoke in a row of bent spokes is straight again"
```

**One question.** The lead gives the three printed sentences and asks, "Which would you like? I recommend the chain because it shows the repair itself. You can change one or say ‘You decide’."

**The answer.** "The chain, but let it hang from the top." The lead tests the change and records it for the same project and piece.

```text
node "${CLAUDE_SKILL_DIR}/scripts/offer-directions.mjs" pick --project "<absolute project folder>" --piece bike-poster --choice 1 --picture "A worn chain hangs from the top edge and one new orange link closes the gap" --by user
```

**Every brief** gets this line.

```text
Picture: A worn chain hangs from the top edge and one new orange link closes the gap. The user chose this idea: keep what it shows. Draw its one subject with care (form, light, material), with the means of this job; simple, never clip art.
```

**Only the designer setting the words** also gets this line.

```text
Words: finish the picture first. Before that, make two quick layouts that really differ, one of them not centred, with the real words and plain shapes, and look at both 270 px wide. Set all lines as one block on one axis; the picture decides where the block stands, not the habit of top left. Keep the second line near the headline, with the same generous margin on every side. No line smaller than about 1/20 of the short side, none in a pale tint. Only the approved colours, in small details too. Render, clear every warning about the words, and hand over a 270 px copy with the final.
```

**First proof.** The new link was hard to spot. The lead sent it back once. "Make the orange link large enough to see the repair at a glance."
