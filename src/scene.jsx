import React from 'react'
import { Award, BookOpen, ClipboardCheck, Video } from 'lucide-react'
const features = [
  [BookOpen, 'Courses', 'Video lessons and study materials, module by module'],
  [Video, 'Live classes', 'Join on time, with automatic attendance'],
  [ClipboardCheck, 'Assessments', 'Assignments, quizzes and a final exam'],
  [Award, 'Certificates', 'Approved by the tutor, with online verification'],
]
// What the platform offers, beside the login form.
export function Features() {
  return (
    <ul className="features">
      {features.map(([Icon, title, text]) => (
        <li key={title}>
          <Icon />
          <div>
            <b>{title}</b>
            <span>{text}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}
