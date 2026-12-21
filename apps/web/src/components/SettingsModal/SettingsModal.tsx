import { useSettings } from '../../context/SettingsContext';
import Modal from '../Modal';
import SettingsToggleButton from './Buttons/SettingsToggleButton';

interface SettingsModalProps {
    modal: boolean;
    setModal: (open: boolean) => void;
}

/** This browser's preferences. (Turn timers and maps are chosen per room, by its host.) */
const SettingsModal = ({ modal, setModal }: SettingsModalProps) => {
    const { lightMode, toggleLightMode } = useSettings();
    return (
        <Modal openModal={modal} closeModal={() => setModal(false)}>
            <div className="grow font-body text-text">
                <SettingsToggleButton
                    settingName="Light mode"
                    settingToggle={toggleLightMode}
                    initiallyOn={lightMode}
                    margin_top="mt-10"
                    margin_bottom="mb-10"
                />
            </div>
        </Modal>
    );
};

export default SettingsModal;
