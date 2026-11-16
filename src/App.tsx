import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { Placeholder } from './components/Placeholder'
import { TodayPage } from './features/today/TodayPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<TodayPage />} />
          <Route path="calendar" element={<Placeholder title="Calendar" phase={3} />} />
          <Route path="lists" element={<Placeholder title="Lists" phase={2} />} />
          <Route path="chores" element={<Placeholder title="Chores" phase={2} />} />
          <Route path="meals" element={<Placeholder title="Meals" phase={5} />} />
          <Route path="*" element={<Placeholder title="Not found" phase={0} />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
