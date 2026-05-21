/**
 * Mock step plans per prompt mode — illustrative differences when no API key.
 * Live OpenAI calls will vary by mode; mocks show the *expected* style gap.
 */

function sled(taskHint) {
  const bench = taskHint.includes('bench 3') ? 'bench 3' : 'your workbench';
  return { bench, isSled: true };
}

function pack() {
  return { bench: 'packing station on the north wall', isSled: false };
}

function contextFromTask(task = '') {
  const t = task.toLowerCase();
  if (t.includes('sled') || t.includes('assemble')) return sled(t);
  return pack();
}

const MOCK_BY_MODE = {
  'zero-shot': (ctx) => [
    {
      step_id: 1,
      ui_label: 'Go to work',
      human_action: 'Walk to your work area.',
      tts_narrative: 'Walk to where you will work on this task.',
      robot_cmd: { type: 'head_move', params: { target: [0, -10, 0] } },
    },
    {
      step_id: 2,
      ui_label: 'Get parts',
      human_action: 'Pick up the items you need for the task.',
      tts_narrative: 'Pick up the parts for this job.',
      robot_cmd: { type: 'head_move', params: { target: [0, -10, 0] } },
    },
    {
      step_id: 3,
      ui_label: 'Start task',
      human_action: 'Do the first action on your task list.',
      tts_narrative: 'Start with the first thing on your list.',
      robot_cmd: { type: 'head_move', params: { target: [0, -10, 0] } },
    },
    {
      step_id: 4,
      ui_label: 'Keep going',
      human_action: 'Finish the middle part of the task.',
      tts_narrative: 'Keep working on the task.',
      robot_cmd: { type: 'head_move', params: { target: [0, -10, 0] } },
    },
    {
      step_id: 5,
      ui_label: 'Finish',
      human_action: 'Complete the last action for this task.',
      tts_narrative: 'Finish the task.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'happy' } },
    },
  ],

  'zero-shot-cot': (ctx) => [
    {
      step_id: 1,
      ui_label: 'Go to bench',
      human_action: ctx.isSled
        ? `Walk to ${ctx.bench} on the shop floor.`
        : 'Walk to the packing station.',
      tts_narrative: 'First, walk to your station for this task.',
      robot_cmd: { type: 'head_move', params: { target: [0, -20, 0] } },
    },
    {
      step_id: 2,
      ui_label: 'Gather parts',
      human_action: ctx.isSled
        ? 'Collect the sled runners and hardware bin for this build.'
        : 'Pick up the pick list and first carton from the shelf.',
      tts_narrative: 'Gather everything you need before you start.',
      robot_cmd: { type: 'head_move', params: { target: [0, -15, 0] } },
    },
    {
      step_id: 3,
      ui_label: 'First action',
      human_action: ctx.isSled
        ? 'Set the sled base plate flat on the bench mat.'
        : 'Read the order number on the pick list.',
      tts_narrative: 'Do the first step of the task carefully.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'ready' } },
    },
    {
      step_id: 4,
      ui_label: 'Continue build',
      human_action: ctx.isSled
        ? 'Attach the front runner using the bolts in the parts bin.'
        : 'Place the matched item into the shipping carton.',
      tts_narrative: 'Move on to the next part of the task.',
      robot_cmd: { type: 'head_move', params: { target: [0, -12, -5] } },
    },
    {
      step_id: 5,
      ui_label: 'Complete',
      human_action: ctx.isSled
        ? 'Tighten all visible bolts with the hex wrench.'
        : 'Seal the carton with packing tape.',
      tts_narrative: 'Finish the last step. Nice work.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'happy' } },
    },
  ],

  'one-shot': (ctx) => [
    {
      step_id: 1,
      ui_label: 'Locate bench',
      human_action: ctx.isSled
        ? 'Locate bench 3 on the south wall of the assembly area.'
        : 'Locate the packing station on the north wall.',
      tts_narrative: 'First, look for your assigned station. I will look that way with you.',
      robot_cmd: { type: 'head_move', params: { target: [0, -30, -10] } },
    },
    {
      step_id: 2,
      ui_label: 'Open parts bin',
      human_action: ctx.isSled
        ? 'Open the parts bin marked with your sled build number.'
        : 'Open the carton slot listed on your pick list.',
      tts_narrative: 'Open the bin for your task number.',
      robot_cmd: { type: 'head_move', params: { target: [0, -20, 0] } },
    },
    {
      step_id: 3,
      ui_label: 'Place base plate',
      human_action: ctx.isSled
        ? 'Place the sled base plate on the green mat at bench 3.'
        : 'Place the first item on the packing table.',
      tts_narrative: 'Set the first part on your work surface.',
      robot_cmd: { type: 'head_move', params: { target: [0, -15, 5] } },
    },
    {
      step_id: 4,
      ui_label: 'Attach runner',
      human_action: ctx.isSled
        ? 'Grasp the front runner and align it with the base plate holes.'
        : 'Match the box label to the order number by eye.',
      tts_narrative: 'Line up the next piece with the part in front of you.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'ready' } },
    },
    {
      step_id: 5,
      ui_label: 'Tighten bolts',
      human_action: ctx.isSled
        ? 'Turn each bolt one quarter turn with the hex wrench.'
        : 'Press tape across the top seam of the carton.',
      tts_narrative: 'Secure the last connection on this task.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'happy' } },
    },
  ],

  'few-shot': (ctx) => [
    {
      step_id: 1,
      ui_label: 'Go to bench 3',
      human_action: ctx.isSled
        ? 'Walk to bench 3 on the south wall.'
        : 'Walk to the packing station on the north wall.',
      tts_narrative: ctx.isSled
        ? "Great, let's start. Walk to bench 3 with me."
        : "Great, let's start. Walk to the packing station.",
      robot_cmd: { type: 'head_move', params: { target: [0, -20, 0] } },
    },
    {
      step_id: 2,
      ui_label: 'Get the bin',
      human_action: ctx.isSled
        ? 'Grasp the parts bin marked with your sled task number.'
        : 'Lift the supply box from the trolley at aisle 4.',
      tts_narrative: 'Pick up the bin for your task from the shelf.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'ready' } },
    },
    {
      step_id: 3,
      ui_label: 'Align runner',
      human_action: ctx.isSled
        ? 'Hold the front runner over the base plate until the holes line up.'
        : 'Read the recipient name on the shipping label.',
      tts_narrative: 'Hold the piece steady. Check that it lines up before the next step.',
      robot_cmd: { type: 'head_move', params: { target: [0, -10, 5] } },
    },
    {
      step_id: 4,
      ui_label: 'Use wrench',
      human_action: ctx.isSled
        ? 'Grasp the hex wrench from hook 2 on the tool wall.'
        : 'Set the matched item into the open shipping carton.',
      tts_narrative: 'Take the tool from the hook. I am looking at the tool wall.',
      robot_cmd: { type: 'head_move', params: { target: [0, -25, 0] } },
    },
    {
      step_id: 5,
      ui_label: 'Finish build',
      human_action: ctx.isSled
        ? 'Tighten each bolt until the wrench stops turning freely.'
        : 'Pull the tape dispenser across the carton seam.',
      tts_narrative: 'You did it. Finish the last step and we are done.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'happy' } },
    },
  ],

  'cot-full': (ctx) => [
    {
      step_id: 1,
      ui_label: 'Bench 3',
      human_action: 'Walk to bench 3 and stand at the green mat.',
      tts_narrative: 'This task happens at bench 3. Walk there now.',
      robot_cmd: { type: 'head_move', params: { target: [0, -22, 0] } },
    },
    {
      step_id: 2,
      ui_label: 'Parts bin',
      human_action: 'Open the sled parts bin labeled with today’s build sheet.',
      tts_narrative: 'Open the bin that matches the paper on your bench.',
      robot_cmd: { type: 'head_move', params: { target: [0, -18, 0] } },
    },
    {
      step_id: 3,
      ui_label: 'Align without forcing',
      human_action: ctx.isSled
        ? 'Rest the front runner on the plate. Wiggle it until both bolt holes show.'
        : 'Compare the box label to the pick list number. Do not use the scanner.',
      tts_narrative:
        'This step confuses people. Move slowly. Line up the holes before you add bolts.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'ready' } },
    },
    {
      step_id: 4,
      ui_label: 'First bolt',
      human_action: 'Drop one bolt through the front hole. Hold it with two fingers.',
      tts_narrative: 'Put one bolt in the front hole. Leave it loose for now.',
      robot_cmd: { type: 'head_move', params: { target: [0, -12, -8] } },
    },
    {
      step_id: 5,
      ui_label: 'Tighten',
      human_action: 'Turn the hex wrench clockwise on each bolt until snug.',
      tts_narrative: 'Tighten each bolt. Stop when the wrench feels firm.',
      robot_cmd: { type: 'antenna_wiggle', params: { animation: 'happy' } },
    },
  ],
};

/** @param {string} mode @param {string} [task] */
export function mockStepsForMode(mode, task = '') {
  const ctx = contextFromTask(task);
  const factory = MOCK_BY_MODE[mode] || MOCK_BY_MODE['zero-shot'];
  return factory(ctx).map((s) => ({ ...s }));
}
