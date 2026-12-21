import { useSettings } from '../../context/SettingsContext';
import Modal from '../Modal';
import SettingsToggleButton from './Buttons/SettingsToggleButton';

interface SettingsModalProps {
    modal: boolean;
    setModal: (open: boolean) => void;
}

const SettingsModal = ({ modal, setModal }: SettingsModalProps) => {
    const { lightMode, toggleTimer, toggleWalls, togglePowerUps, toggleLightMode } = useSettings();
    return (
        <Modal openModal={modal} closeModal={() => setModal(false)}>
            <div className="grow font-body text-text">
                <SettingsToggleButton settingName="Timer" settingToggle={toggleTimer} margin_top="mt-10" />
                <SettingsToggleButton settingName="Walls" settingToggle={toggleWalls} />
                <SettingsToggleButton settingName="Power Ups" settingToggle={togglePowerUps} margin_bottom="mb-10" />
                <SettingsToggleButton
                    settingName="Light Mode"
                    settingToggle={toggleLightMode}
                    initiallyOn={lightMode}
                    margin_bottom="mb-10"
                />
            </div>
        </Modal>
    );
};

export default SettingsModal;
