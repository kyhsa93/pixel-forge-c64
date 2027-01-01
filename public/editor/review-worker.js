importScripts(
  "master.js",
  "legacy.js",
  "standard.js",
  "human.js",
  "engine.js",
  "library.js",
  "variants.js",
  "pipeline.js",
);
onmessage = ({ data }) => {
  try {
    const { project, action } = data;
    postMessage(
      action === "motion"
        ? ForgePipeline.motionCheck(project)
        : ForgePipeline.batch(project),
    );
  } catch (e) {
    postMessage({ error: e.message });
  }
};
