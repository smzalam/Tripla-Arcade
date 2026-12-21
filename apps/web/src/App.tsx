import { MotionConfig } from 'framer-motion';
import { DailyProvider } from './context/DailyProvider';
import { NavigationProvider } from './context/NavigationProvider';
import { RoomProvider } from './context/RoomProvider';
import { SettingsProvider } from './context/SettingsProvider';
import Dashboard from './pages/Dashboard';

function App() {
    return (
        <div className="h-screen w-screen grid grid-cols-1 grid-rows-1 overflow-hidden">
            <MotionConfig reducedMotion="user">
                <SettingsProvider>
                    <NavigationProvider>
                        <RoomProvider>
                            <DailyProvider>
                                <Dashboard />
                            </DailyProvider>
                        </RoomProvider>
                    </NavigationProvider>
                </SettingsProvider>
            </MotionConfig>
        </div>
    );
}

export default App;
