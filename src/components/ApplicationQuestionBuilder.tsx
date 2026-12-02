import type { ApplicationQuestion, QuestionType } from "../types/job";
import { useState } from "react";

type Props = {
  questions: ApplicationQuestion[];
  onChange: (questions: ApplicationQuestion[]) => void;
};

const inputClass =
  "mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm " +
  "focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500";

export default function ApplicationQuestionBuilder({
  questions,
  onChange,
}: Props) {
  const [draggedId, setDraggedId] = useState<string | null>(null);

  function moveQuestion(questionId: string, targetIndex: number) {
    const currentIndex = questions.findIndex(
      (question) => question.id === questionId,
    );

    if (
      currentIndex === -1 ||
      targetIndex < 0 ||
      targetIndex >= questions.length ||
      currentIndex === targetIndex
    ) {
      return;
    }

    const reordered = [...questions];
    const [question] = reordered.splice(currentIndex, 1);
    reordered.splice(targetIndex, 0, question);

    onChange(reordered);
  }

  function addQuestion() {
    onChange([
      ...questions,
      {
        id: crypto.randomUUID(),
        label: "",
        type: "text",
        required: false,
        options: [],
      },
    ]);
  }

  function updateQuestion(id: string, changes: Partial<ApplicationQuestion>) {
    onChange(
      questions.map((question) =>
        question.id === id ? { ...question, ...changes } : question,
      ),
    );
  }

  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold text-gray-900">
        Application questions
      </h3>

      {questions.map((question, index) => {
        const hasChoices =
          question.type === "radio" || question.type === "checkbox";

        return (
          <fieldset
            key={question.id}
            onDragOver={(event) => {
              if (draggedId === null) return;

              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }}
            onDrop={(event) => {
              if (draggedId === null) return;

              event.preventDefault();
              moveQuestion(draggedId, index);
              setDraggedId(null);
            }}
            className={`space-y-3 rounded-lg border p-4 ${
              draggedId === question.id
                ? "border-teal-500 bg-teal-50/40"
                : "border-gray-200"
            }`}
          >
            <legend className="px-1 text-sm font-medium">
              Question {index + 1}
            </legend>

            {questions.length > 1 && (
              <div className="flex items-center justify-between gap-3">
                <span
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", question.id);
                    setDraggedId(question.id);
                  }}
                  onDragEnd={() => setDraggedId(null)}
                  className="inline-flex cursor-grab select-none items-center gap-2
                 rounded-md border border-gray-200 px-3 py-1.5 text-sm
                 text-gray-600 active:cursor-grabbing"
                >
                  <span aria-hidden="true">⠿</span>
                  Drag to move
                </span>

                <label className="flex items-center gap-2 text-sm text-gray-700">
                  Position
                  <select
                    aria-label={`Position for ${question.label || `Question ${index + 1}`}`}
                    value={index}
                    onChange={(event) =>
                      moveQuestion(question.id, Number(event.target.value))
                    }
                    className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
                  >
                    {questions.map((item, position) => (
                      <option key={item.id} value={position}>
                        {position + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <label className="block text-sm">
              Question label
              <input
                className={inputClass}
                value={question.label}
                placeholder="e.g. Which work modes are you open to?"
                onChange={(event) =>
                  updateQuestion(question.id, { label: event.target.value })
                }
              />
            </label>

            <label className="block text-sm">
              Answer type
              <select
                className={inputClass}
                value={question.type}
                onChange={(event) =>
                  updateQuestion(question.id, {
                    type: event.target.value as QuestionType,
                  })
                }
              >
                <option value="text">Short text</option>
                <option value="textarea">Long text</option>
                <option value="radio">Radio buttons — choose one</option>
                <option value="checkbox">
                  Checkboxes — choose one or more
                </option>
              </select>
            </label>

            {hasChoices && (
              <label className="block text-sm">
                Choices (one per line)
                <textarea
                  rows={3}
                  className={inputClass}
                  placeholder={"Hybrid\nRemote\nOffice"}
                  value={question.options.join("\n")}
                  onChange={(event) =>
                    updateQuestion(question.id, {
                      options: event.target.value.split("\n"),
                    })
                  }
                />
              </label>
            )}

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={question.required}
                  onChange={(event) =>
                    updateQuestion(question.id, {
                      required: event.target.checked,
                    })
                  }
                />
                Candidate must answer
              </label>

              <button
                type="button"
                className="text-sm text-rose-700 underline"
                onClick={() =>
                  onChange(questions.filter((item) => item.id !== question.id))
                }
              >
                Remove question
              </button>
            </div>
          </fieldset>
        );
      })}

      <button
        type="button"
        onClick={addQuestion}
        className="rounded-md border border-teal-600 px-3 py-2 text-sm font-medium text-teal-700"
      >
        + Add question
      </button>
    </section>
  );
}
