import { NavigationProvider } from './context/NavigationProvider';
import { RoomProvider } from './context/RoomProvider';
import { SettingsProvider } from './context/SettingsProvider';
import Dashboard from './pages/Dashboard';

function App() {
    return (
        <div className="h-screen w-screen grid grid-cols-1 grid-rows-1 overflow-hidden">
            <SettingsProvider>
                <NavigationProvider>
                    <RoomProvider>
                        <Dashboard />
                    </RoomProvider>
                </NavigationProvider>
            </SettingsProvider>
        </div>
    );
}

export default App;
