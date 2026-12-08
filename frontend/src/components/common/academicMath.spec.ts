import { expect, test, type Page } from "@playwright/test";
import { STORAGE_KEYS } from "../../context/persistence/localStore";

const appUrl = process.env.SCHOLYX_TEST_URL || "http://localhost:3000";
const expression = String.raw`\underbrace{${Array.from({ length: 52 }, (_, index) => `x_{${index}}`).join("+")}}_{n}`;
const question = {
  id: "math-test-1",
  subjectId: "toan",
  type: "choice",
  topic: "Toán",
  content: "Giá trị của $y=x^2$ bằng bao nhiêu?\n\n$$" + expression + "$$",
  options: [
    String.raw`$\frac{1}{2}$`,
    "$" + expression + "$",
    "Phương án thường",
  ],
  correctOptionIndex: 0,
};

for (const [width, theme] of [
  [360, "night"],
  [768, "day"],
  [1024, "night"],
  [1440, "day"],
] as const) {
  test(`guest math, layout and scoring on ${width}px (${theme})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/**", (route) =>
      route.fulfill({ status: 401, json: { message: "Guest" } }),
    );
    await page.addInitScript(
      ({ key, questions }) => {
        localStorage.setItem(key, JSON.stringify(questions));
      },
      {
        key: STORAGE_KEYS.questions,
        questions: [
          question,
          {
            ...question,
            id: "math-test-2",
            content: "Tính $x_2$.",
            options: ["Đúng", "Sai"],
          },
        ],
      },
    );
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /hydration|descendant|validateDOMNesting/i.test(message.text())
      ) {
        errors.push(message.text());
      }
    });
    await page.goto(appUrl, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("button", { name: "Làm Thử 10 Câu (Khách)", exact: true })
      .click();
    await page
      .locator("html")
      .evaluate((html, value) => html.setAttribute("data-theme", value), theme);
    await expect(page.getByText(/Giá trị của .* bằng bao nhiêu/)).toBeVisible();
    await expect(page.locator(".scholyx-rich-content .katex")).toHaveCount(4);
    await expect(
      page.locator(".scholyx-rich-content .katex-display"),
    ).toHaveCount(1);
    await expect(
      page.locator(".scholyx-rich-inline :is(p,div,button,a)"),
    ).toHaveCount(0);
    await expect(
      page.getByText("Phương án thường", { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const block = page.locator(".katex-display");
    const inline = page.locator(".scholyx-rich-inline .katex").last();
    for (const formula of [block, inline]) {
      const css = await formula.evaluate((el) => ({
        width: el.clientWidth,
        scrollWidth: el.scrollWidth,
        classes: el.className,
        clipped: el.scrollWidth > el.clientWidth,
        overflowX: getComputedStyle(el).overflowX,
        right: el.getBoundingClientRect().right,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(css.clipped, JSON.stringify(css)).toBe(true);
      expect(css.overflowX).toBe("auto");
      expect(css.right).toBeLessThanOrEqual(css.clientWidth);
    }
    const firstOption = page.locator(".scholyx-rich-inline .katex").first();
    await expect(firstOption).toHaveCSS("font-family", /KaTeX_Main/);
    await firstOption.click();
    await page.getByRole("button", { name: "Câu tiếp theo" }).click();
    await expect(page.locator(".scholyx-rich-content .katex")).toHaveCount(1);
    await page.getByText("Đúng", { exact: true }).click();
    await page.getByRole("button", { name: "Xem Kết Quả Làm Thử" }).click();
    await expect(page.getByText("2 / 2", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

async function mockStudent(page: Page) {
  const student = {
    id: "math-test-student",
    fullName: "Học sinh kiểm thử",
    role: "student",
    grade: 12,
  };
  await page.route("**/api/**", (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/auth/me":
        return route.fulfill({ json: { user: student } });
      case "/api/profile":
        return route.fulfill({
          json: { user: student, profile: { selected_subjects: ["toan"] } },
        });
      case "/api/courses/catalog":
        return route.fulfill({
          json: { courses: [], enrollments: [], topics: [], subjects: [] },
        });
      case "/api/questions":
        return route.fulfill({
          json: {
            items: [
              {
                ma_cau_hoi: "review-math",
                ma_mon: "TOAN",
                muc_do: "biet",
                noi_dung: "Câu hỏi API: $x^4$.",
              },
            ],
          },
        });
      case "/api/exams":
        return route.fulfill({ json: { items: [] } });
      default:
        return route.fulfill({ json: {} });
    }
  });
}

test("lesson keeps rich Markdown and renders both formula tab and lightbox", async ({
  page,
}) => {
  await mockStudent(page);
  const lesson = {
    id: "les-toan-1",
    subjectId: "toan",
    chapterId: "math-test",
    grade: 12,
    order: 1,
    accessTier: "public",
    status: "published",
    title: "Bài học kiểm thử",
    summary: "Tóm tắt $x^2$.",
    content:
      "### Lý thuyết\n\nCho $x^2$.\n\n$$y=2x$$\n\n| A |\n|---|\n| $a_n$ |",
    keyFormulas: [String.raw`$\frac{1}{2}$`, "Biểu thức cũ: a * b * c"],
  };
  await page.addInitScript(
    ({ key, lesson }) => localStorage.setItem(key, JSON.stringify([lesson])),
    { key: STORAGE_KEYS.lessons, lesson },
  );
  await page.goto(`${appUrl}/#/lessons/detail`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("heading", { name: "Lý thuyết", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".scholyx-lesson-content .katex")).toHaveCount(3);
  await expect(
    page.locator(".scholyx-lesson-content table .katex"),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Công Thức Cốt Lõi", exact: true })
    .click();
  await expect(
    page.getByText("Biểu thức cũ: a * b * c", { exact: true }),
  ).toBeVisible();
  await page.locator(".scholyx-rich-inline .katex").last().click();
  await expect(
    page.getByText("Phóng To Công Thức Cốt Lõi (Lightbox)", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".scholyx-rich-content .katex")).toHaveCount(3);
});

test("comprehensive review uses the API question field without nesting a link in the card", async ({
  page,
}) => {
  await mockStudent(page);
  await page.goto(`${appUrl}/#/review-progress`, {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("button", { name: "Ôn Tập Tổng Hợp", exact: true })
    .click();
  const area = page.getByTestId("review-questions");
  await expect(area.getByText(/Câu hỏi API:/)).toBeVisible();
  await expect(area.locator("button .katex")).toHaveCount(1);
  await expect(area.locator("button a")).toHaveCount(0);
});

test("CMS uses the existing renderer and keeps the editor content after rejection", async ({
  page,
}) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me")
      return route.fulfill({
        json: {
          user: { id: "math-cms-test", role: "qtnd", fullName: "Người soạn" },
        },
      });
    if (
      route.request().method() === "PUT" &&
      path.startsWith("/api/cms/questions/")
    ) {
      return route.fulfill({
        status: 400,
        json: {
          error: "Kiểm tra lại trường content",
          code: "MATH_CONTENT_REVIEW_REQUIRED",
        },
      });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto(`${appUrl}/#/cms/questions`, {
    waitUntil: "domcontentloaded",
  });
  const panel = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: /CMS PostgreSQL/ }) });
  const body = panel.getByPlaceholder("Nội dung hoặc mô tả");
  await panel.getByLabel("CMS title").fill("Câu Toán thử");
  await body.fill("Tính $x^2$.");
  await panel.getByText("Xem trước nội dung", { exact: true }).click();
  await expect(panel.locator(".katex")).toHaveCount(1);
  await body.fill("Tính $x^2.");
  await panel.getByRole("button", { name: "Tạo mới PostgreSQL" }).click();
  await expect(panel.getByRole("status")).toHaveText(
    /Kiểm tra lại trường content/,
  );
  await expect(body).toHaveValue("Tính $x^2.");
});
