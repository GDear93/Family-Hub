import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { AppShell } from './components/AppShell'
import { Gate } from './components/Gate'
import { Placeholder } from './components/Placeholder'
import { CalendarPage } from './features/calendar/CalendarPage'
import { ChoresPage } from './features/chores/ChoresPage'
import { FamilyPage } from './features/family/FamilyPage'
import { ListsPage } from './features/lists/ListsPage'
import { MealsPage } from './features/meals/MealsPage'
import { TodayPage } from './features/today/TodayPage'
import { HouseholdProvider } from './household/HouseholdProvider'

export default function App() {
  return (
    <AuthProvider>
      <HouseholdProvider>
        <BrowserRouter>
          <Gate>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<TodayPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="lists" element={<ListsPage />} />
                <Route path="chores" element={<ChoresPage />} />
                <Route path="meals" element={<MealsPage />} />
                <Route path="family" element={<FamilyPage />} />
                <Route path="*" element={<Placeholder title="Not found" phase={0} />} />
              </Route>
            </Routes>
          </Gate>
        </BrowserRouter>
      </HouseholdProvider>
    </AuthProvider>
  )
}
