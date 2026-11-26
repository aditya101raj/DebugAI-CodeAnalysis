const { parse } = require("@babel/parser");

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
});

process.stdin.on("end", () => {
  try {
    const { code, language } = JSON.parse(input);
    const plugins = language === "react" ? ["jsx"] : [];

    parse(code, {
      sourceType: "unambiguous",
      plugins,
      allowReturnOutsideFunction: true,
    });

    process.stdout.write(JSON.stringify({ ok: true }));
  } catch (error) {
    process.stdout.write(JSON.stringify({
      ok: false,
      line: error?.loc?.line ?? null,
      description: error?.message?.replace(/\s*\(\d+:\d+\)\s*$/, "") || "Invalid JavaScript syntax.",
    }));
  }
});
